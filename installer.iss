[Setup]
AppId={{8D6B5D9E-3C7A-4F21-9A2B-1E4C9A7F1024}
AppName=PhotoID Studio
AppVersion=1.0
AppPublisher=PhotoID Studio
DefaultDirName={autopf}\PhotoID Studio
DefaultGroupName=PhotoID Studio
AllowNoIcons=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=dist_setup
OutputBaseFilename=PhotoID_Studio_Kurulum
SetupIconFile=app.ico
UninstallDisplayIcon={app}\PhotoID Studio.exe
Compression=lzma2/fast
SolidCompression=no
WizardStyle=modern
ChangesAssociations=yes

[Languages]
Name: "turkish"; MessagesFile: "compiler:Languages\Turkish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "dist_onedir\PhotoID Studio\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\PhotoID Studio"; Filename: "{app}\PhotoID Studio.exe"
Name: "{group}\PhotoID Studio Kaldır"; Filename: "{uninstallexe}"
Name: "{autodesktop}\PhotoID Studio"; Filename: "{app}\PhotoID Studio.exe"; Tasks: desktopicon

[Registry]
Root: HKA; Subkey: "Software\Classes\.photoid"; ValueType: string; ValueName: ""; ValueData: "PhotoIDStudio.Project"; Flags: uninsdeletevalue
Root: HKA; Subkey: "Software\Classes\PhotoIDStudio.Project"; ValueType: string; ValueName: ""; ValueData: "PhotoID Studio Proje Dosyası"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\PhotoIDStudio.Project\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\PhotoID Studio.exe,0"
Root: HKA; Subkey: "Software\Classes\PhotoIDStudio.Project\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\PhotoID Studio.exe"" ""%1"""

[Run]
Filename: "{app}\PhotoID Studio.exe"; Description: "{cm:LaunchProgram,PhotoID Studio}"; Flags: nowait postinstall skipifsilent
