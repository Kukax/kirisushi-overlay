@echo off
title Piper TTS - voz del chat (servidor local)
cd /d %~dp0

rem Piper necesita Python 3.12 de 64 bits: las versiones nuevas (3.13/3.14)
rem no tienen wheels compatibles de onnxruntime / piper-phonemize y pip
rem falla con "ResolutionImpossible" aunque se actualice pip.
rem
rem Auto-bootstrap: si no hay un Python 3.12 usable, se descarga el Python
rem embebido oficial (portable) en assets\piper\runtime y ahi se instala
rem Piper. No toca el Python del sistema. Los siguientes arranques lo reusan.

set "RT=%~dp0assets\piper\runtime"
set "RP=%RT%\python.exe"
set "ZIP=%~dp0assets\piper\python-embed.zip"
set "PYEMBED_URL=https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip"

if exist "%RP%" goto :run_embedded
if defined PIPER_FORCE_EMBEDDED goto :bootstrap_embedded

set "PYCMD="
py -3.12 --version >nul 2>&1 && set "PYCMD=py -3.12"
if not defined PYCMD (
    python -c "import sys; raise SystemExit(0 if sys.version_info[:2]==(3,12) and sys.maxsize>2**32 else 1)" >nul 2>&1 && set "PYCMD=python"
)
if not defined PYCMD goto :bootstrap_embedded
%PYCMD% -c "import sys; raise SystemExit(0 if sys.version_info[:2]==(3,12) and sys.maxsize>2**32 else 1)" >nul 2>&1 || goto :bootstrap_embedded

set "VENV=%~dp0assets\piper\venv"
set "VPY=%VENV%\Scripts\python.exe"

if exist "%VPY%" (
    "%VPY%" -c "import sys; raise SystemExit(0 if sys.version_info[:2]==(3,12) and sys.maxsize>2**32 else 1)" >nul 2>&1 && goto :checkpiper
    echo El entorno anterior usa otro Python. Lo recreo...
    rmdir /s /q "%VENV%"
)

echo Creando entorno aislado de Piper...
%PYCMD% -m venv "%VENV%" || goto :err

:checkpiper
echo Revisando Piper (CPU)...
"%VPY%" -c "import piper_tts" 2>nul || "%VPY%" -c "import piper" 2>nul || "%VPY%" -m pip install piper-tts || goto :err

"%VPY%" piper-server.py %*
goto :eof

:bootstrap_embedded
echo No se encontro Python 3.12 usable. Descargando Python portable...
if not exist "%RT%" mkdir "%RT%" || goto :err
if exist "%ZIP%" del /q "%ZIP%"
curl.exe -L -o "%ZIP%" "%PYEMBED_URL%" || goto :err
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Force -LiteralPath '%~dp0assets\piper\python-embed.zip' -DestinationPath '%RT%'"
if errorlevel 1 goto :err
del /q "%ZIP%"
goto :run_embedded

:run_embedded
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='%RT%\python312._pth'; $t=[IO.File]::ReadAllText($p); $t=$t -replace '#import site.*','import site'; [IO.File]::WriteAllText($p,$t)" 2>nul
if not exist "%RT%\Lib\site-packages\pip\__init__.py" (
    echo Instalando pip en el Python portable...
    curl.exe -L -o "%RT%\get-pip.py" https://bootstrap.pypa.io/get-pip.py || goto :err
    "%RP%" "%RT%\get-pip.py" || goto :err
)
echo Revisando Piper (CPU) en el Python portable...
"%RP%" -c "import piper_tts" 2>nul || "%RP%" -c "import piper" 2>nul || "%RP%" -m pip install piper-tts || goto :err
"%RP%" piper-server.py %*
goto :eof

:err
echo.
echo No se pudo preparar Piper. Revisa la conexion a internet e intentalo de nuevo.
echo Si sigue fallando a mano: instala Python 3.12.x de 64 bits desde
echo https://www.python.org/downloads/ ^(marcando "Add python.exe to PATH"^)
echo Si falla el portable ya descargado, borra assets\piper\runtime y reintenta.
pause
