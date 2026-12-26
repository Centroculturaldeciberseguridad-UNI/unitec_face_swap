@echo off
setlocal
cd /d "%~dp0"
set "ANOTHERFACE_PROVIDER=cuda"
set "ANOTHERFACE_REQUIRE_CUDA=1"
set "ANOTHERFACE_SWAPPER=auto"
echo RTX - el modelo debe ejecutar en CUDA; un fallo no iniciara CPU silenciosamente.
if /I "%~1"=="--local" (
  call npm.cmd run start:ai
) else (
  call npm.cmd run start:worker
)
exit /b %errorlevel%
