@echo off
cd /d "%~dp0"
echo ============================================
echo   PhotoID Studio - Kurulum ve Baslatma
echo ============================================
echo.

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [HATA] Python 3.11+ bulunamadi. Lutfen python.org uzerinden Python kurun ve "Add python.exe to PATH" secenegini isaretleyin.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Sanal ortam (.venv) olusturuluyor...
    python -m venv .venv
    if %errorlevel% neq 0 pause & exit /b 1
)

".venv\Scripts\python.exe" -c "import cv2, PIL, PySide6, onnxruntime" >nul 2>nul
if %errorlevel% neq 0 (
    echo [2/3] Gerekli kutuphaneler kuruluyor...
    ".venv\Scripts\python.exe" -m pip install --upgrade pip
    ".venv\Scripts\pip.exe" install -r requirements.txt
    if %errorlevel% neq 0 pause & exit /b 1
)

if not exist "models\rmbg14.onnx" (
    echo [3/3] Yuksek hassasiyetli arka plan modeli (RMBG-1.4, ~168 MB) indiriliyor...
    ".venv\Scripts\python.exe" download_models.py
)

echo Uygulama baslatiliyor...
if exist ".venv\Scripts\pythonw.exe" (
    start "" ".venv\Scripts\pythonw.exe" "app.py"
) else (
    ".venv\Scripts\python.exe" "app.py"
)
