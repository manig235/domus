[Setup]
AppId=Domus.Local.Windows
AppName=Domus
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\Domus
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=Domus-Setup
UninstallDisplayIcon={app}\Domus.exe
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\dist\Domus\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Domus"; Filename: "{app}\Domus.exe"
Name: "{userdesktop}\Domus"; Filename: "{app}\Domus.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Run]
Filename: "{app}\Domus.exe"; Description: "Open Domus"; Flags: nowait postinstall skipifsilent
