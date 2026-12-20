$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
# Not build/domus: PyInstaller works in build/Domus, the same folder on case-insensitive Windows, and --clean wipes it
New-Item -ItemType Directory -Force src-build/domus | Out-Null
Copy-Item server.py,launcher.py,windows/native.py src-build/domus/
Set-Content src-build/domus/__init__.py ''
python -m PyInstaller --noconfirm --clean --windowed --name Domus --paths src-build --collect-all winpty --collect-all webview --collect-all pythonnet --collect-all clr_loader --hidden-import clr --collect-submodules uvicorn --add-data 'static:domus/static' --add-data 'LICENSE:.' --icon static/icon-192.png windows/desktop.py
$compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
$version = (Select-String -Path server.py -Pattern '^WINDOWS_VERSION = "(.+?)"').Matches[0].Groups[1].Value
& $compiler "/DAppVersion=$version" windows/setup.iss
