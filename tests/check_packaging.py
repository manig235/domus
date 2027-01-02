"""Check the exact contents of the source distribution and wheel."""

import argparse
import configparser
import stat
import tarfile
import tomllib
from email.parser import BytesParser
from email.policy import default
from pathlib import Path, PurePosixPath
from zipfile import ZipFile


def check_files(actual, expected):
    assert len(actual) == len(set(actual)), "Duplicate archive entries"
    extras = set(actual) - expected
    missing = expected - set(actual)
    assert not extras and not missing, (sorted(extras), sorted(missing))


def check_metadata(data, project, root):
    metadata = BytesParser(policy=default).parsebytes(data)
    assert metadata["Name"] == project["name"] == "domus-agents"
    assert metadata["Version"] == project["version"]
    assert metadata["Requires-Python"] == project["requires-python"]
    assert metadata["Summary"] == project["description"]
    assert metadata["License-Expression"] == project["license"] == "MIT"
    assert metadata.get_all("License-File") == project["license-files"] == ["LICENSE"]
    assert metadata["Description-Content-Type"] == "text/markdown"
    description = metadata.get_payload(decode=True).decode("utf-8")
    readme = (root / project["readme"]).read_text(encoding="utf-8")
    assert description.rstrip("\n") == readme.rstrip("\n")
    assert set(metadata.get_all("Project-URL")) == {f"{name}, {url}" for name, url in project["urls"].items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sdist", type=Path)
    parser.add_argument("wheel", type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    config = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
    project = config["project"]
    dist = f"domus_agents-{project['version']}"
    runtime = {"launcher.py", "notify_hook.py", "server.py"}
    found = {pattern: [path.relative_to(root).as_posix() for path in root.glob(pattern)]
             for pattern in config["tool"]["setuptools"]["package-data"]["domus"]}
    assert all(found.values()), found  # every pattern matches something
    assets = {path for paths in found.values() for path in paths}
    assert assets and all(path.startswith("static/") for path in assets)
    source = runtime | assets | {
        "LICENSE", "MANIFEST.in", "PYPI.md", "README.md", "SECURITY.md", "_build.py", "pyproject.toml", "uv.lock",
        "tests/check_chat.py", "tests/check_feedback.py", "tests/check_packaging.py",
        "tests/check_coach_model.py", "tests/check_coach_flow.py",
        "tests/check_profiles.py", "tests/check_release.py", "tests/check_windows.py", "tests/check_linux_proxy.py",
        "windows/wm.cmd", "windows/wm.py",
        "docs/desktop.png", "docs/phone.png", "docs/setup.png",
    }
    source.update(path.relative_to(root).as_posix() for path in (root / "tests/screens").glob("*.txt"))
    egg_info = {
        "PKG-INFO", "SOURCES.txt", "dependency_links.txt", "entry_points.txt", "requires.txt", "top_level.txt",
    }
    sdist_files = {f"{dist}/{path}" for path in source | {"PKG-INFO", "setup.cfg"}}
    sdist_files.update(f"{dist}/domus_agents.egg-info/{path}" for path in egg_info)
    sdist_dirs = {str(parent) for path in sdist_files for parent in PurePosixPath(path).parents} - {"."}
    with tarfile.open(args.sdist, "r:gz") as archive:
        members = archive.getmembers()
        assert all(member.isfile() or member.isdir() for member in members)
        check_files([member.name for member in members if member.isfile()], sdist_files)
        check_files([member.name for member in members if member.isdir()], sdist_dirs)
        check_metadata(archive.extractfile(f"{dist}/PKG-INFO").read(), project, root)
        for path in source:
            assert archive.extractfile(f"{dist}/{path}").read() == (root / path).read_bytes(), path

    dist_info = f"{dist}.dist-info"
    wheel_files = {f"domus/{path}" for path in runtime | assets}
    wheel_files.update(f"{dist_info}/{path}" for path in {"METADATA", "RECORD", "WHEEL", "entry_points.txt", "top_level.txt"})
    wheel_license = f"{dist_info}/licenses/LICENSE"
    wheel_files.add(wheel_license)
    with ZipFile(args.wheel) as archive:
        assert all(not stat.S_ISLNK(entry.external_attr >> 16) for entry in archive.infolist())
        check_files(archive.namelist(), wheel_files)
        check_metadata(archive.read(f"{dist_info}/METADATA"), project, root)
        assert archive.read(wheel_license) == (root / "LICENSE").read_bytes()
        entry_points = configparser.ConfigParser()
        entry_points.read_string(archive.read(f"{dist_info}/entry_points.txt").decode("utf-8"))
        assert dict(entry_points["console_scripts"]) == {
            "domus": "domus.launcher:main",
        }
        for path in runtime | assets:
            assert archive.read(f"domus/{path}") == (root / path).read_bytes(), path

    print("check_packaging: ok")


if __name__ == "__main__":
    main()
