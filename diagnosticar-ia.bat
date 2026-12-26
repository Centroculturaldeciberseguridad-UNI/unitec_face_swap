@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv-ai\Scripts\python.exe" (
  echo Falta el entorno. Ejecuta instalar-ia-local.bat.
  exit /b 1
)
".venv-ai\Scripts\python.exe" -u local-ai\diagnose_runtime.py
exit /b %errorlevel%
