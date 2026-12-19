@echo off
cd /d "%~dp0"
echo ============================================
echo   PhotoID Studio - Paketleme ve Kurulum
echo ============================================
echo.
if not exist ".venv\Scripts\pyinstaller.exe" (
    echo [HATA] PyInstaller bulunamadi. Kuruluyor...
    ".venv\Scripts\pip.exe" install pyinstaller
)

echo [1/3] Hizli acilan masaustu klasoru (onedir) derleniyor...
".venv\Scripts\pyinstaller.exe" --noconfirm --clean --onedir --windowed ^
  --name "PhotoID Studio" ^
  --icon="app.ico" ^
  --add-data "app.ico;." ^
  --add-data "static;static" ^
  --add-data "models;models" ^
  --collect-binaries onnxruntime ^
  --exclude-module webview --exclude-module pythonnet --exclude-module clr_loader ^
  --exclude-module torch --exclude-module torchvision --exclude-module ultralytics ^
  --exclude-module matplotlib --exclude-module scipy --exclude-module numba ^
  --exclude-module llvmlite --exclude-module sympy --exclude-module pymupdf ^
  --exclude-module fitz --exclude-module reportlab --exclude-module trimesh ^
  --exclude-module shapely --exclude-module whisper --exclude-module tiktoken ^
  --exclude-module polars --exclude-module tkinter ^
  --distpath "dist_onedir" ^
  app.py

echo.
echo [2/3] Inno Setup ile Kurulum Sihirbazi (Setup.exe) derleniyor...
set "ISCC="
if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if exist "%LocalAppData%\Programs\Inno Setup 6\ISCC.exe" set "ISCC=%LocalAppData%\Programs\Inno Setup 6\ISCC.exe"

if "%ISCC%"=="" (
    echo [BILGI] Inno Setup 6 bulunamadi. Sadece dist_onedir olusturuldu.
    pause
    exit /b 0
)

"%ISCC%" "installer.iss"
echo.
echo [3/3] Tamamlandi! Cikti: dist_setup\PhotoID_Studio_Kurulum.exe
pause
