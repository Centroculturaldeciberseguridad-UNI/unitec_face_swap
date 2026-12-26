@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv-ai\Scripts\python.exe" (
  echo Falta .venv-ai. Ejecuta preparar-rtx-ia.bat.
  exit /b 1
)
".venv-ai\Scripts\python.exe" -c "import socket; s=socket.socket(); r=s.connect_ex(('127.0.0.1',8766)); s.close(); raise SystemExit(1 if r==0 else 0)"
if errorlevel 1 (
  echo Deten el motor de IA con Ctrl + C antes de reparar sus bibliotecas.
  exit /b 1
)
echo Reparando bibliotecas del entorno. Se conservan modelos y .env.ai.
".venv-ai\Scripts\python.exe" -m pip install --upgrade -r local-ai\requirements-cuda.txt -c local-ai\requirements-base.txt
if errorlevel 1 exit /b 1
".venv-ai\Scripts\python.exe" -u local-ai\cuda_libraries.py
if not errorlevel 1 goto diagnose
echo Verificando una copia nueva y completa de cuDNN...
".venv-ai\Scripts\python.exe" -m pip install --force-reinstall --no-deps --no-cache-dir "nvidia-cudnn-cu12>=9.7,<10"
if errorlevel 1 exit /b 1
".venv-ai\Scripts\python.exe" -u local-ai\cuda_libraries.py
if errorlevel 1 (
  echo La carga sigue fallando. Conserva este mensaje; puede faltar Visual C++ x64.
  echo Instalador oficial: https://aka.ms/vs/17/release/vc_redist.x64.exe
  exit /b 1
)
:diagnose
set "ANOTHERFACE_PROVIDER=cuda"
set "ANOTHERFACE_REQUIRE_CUDA=1"
".venv-ai\Scripts\python.exe" -u local-ai\diagnose_runtime.py --configure cuda
exit /b %errorlevel%
