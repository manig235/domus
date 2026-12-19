$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
New-Item -ItemType Directory -Force build/mobile_cc | Out-Null
Copy-Item server.py,launcher.py,windows/native.py build/mobile_cc/
Set-Content build/mobile_cc/__init__.py ''
python -m PyInstaller --noconfirm --clean --windowed --name Domus --paths build --collect-all winpty --collect-submodules uvicorn --add-data 'static:mobile_cc/static' --add-data 'LICENSE:.' --icon static/icon-192.png windows/desktop.py
$compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
& $compiler windows/setup.iss
