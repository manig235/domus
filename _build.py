"""Ship only the runtime modules from the checkout root."""

from setuptools.command.build_py import build_py


class BuildPython(build_py):
    def find_package_modules(self, package, package_dir):
        return [
            module
            for module in super().find_package_modules(package, package_dir)
            if module[1] in {"launcher", "notify_hook", "server"}
        ]
