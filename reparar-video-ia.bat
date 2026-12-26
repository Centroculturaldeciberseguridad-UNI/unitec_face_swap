@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv-ai\Scripts\python.exe" (
  echo Falta el entorno Python. Ejecuta instalar-ia-local.bat.
  exit /b 1
)
".venv-ai\Scripts\python.exe" -u local-ai\stream_runtime.py --repair
if errorlevel 1 exit /b 1
echo Listo. Inicia iniciar-rtx-ia.bat --local y recarga con Ctrl + F5.
exit /b 0
