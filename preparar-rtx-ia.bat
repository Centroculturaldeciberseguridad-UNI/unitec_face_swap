@echo off
setlocal
cd /d "%~dp0"
echo Deten primero el motor de IA con Ctrl + C. Se conservaran los modelos y .env.ai.
call instalar-ia-local.bat --cuda
if errorlevel 1 exit /b 1
call mejorar-ia-local.bat
if errorlevel 1 exit /b 1
call instalar-detalle-ia.bat
if errorlevel 1 exit /b 1
".venv-ai\Scripts\python.exe" -u local-ai\diagnose_runtime.py --configure cuda
if errorlevel 1 exit /b 1
echo RTX preparada. Inicia con iniciar-rtx-ia.bat.
exit /b 0
