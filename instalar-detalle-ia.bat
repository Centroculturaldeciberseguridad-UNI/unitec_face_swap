@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv-ai\Scripts\python.exe" (
  echo Primero ejecuta preparar-rtx-ia.bat o instalar-ia-local.bat.
  exit /b 1
)
echo GFPGAN 1.4 - restauracion opcional de 512 px, 340 MB. Se conserva .env.ai.
".venv-ai\Scripts\python.exe" -u local-ai\download_models.py --enhance
if errorlevel 1 exit /b 1
echo Reinicia el motor. Automatica prioriza el tiempo; GFPGAN prioriza detalle.
exit /b 0
