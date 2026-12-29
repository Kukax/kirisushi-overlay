@echo off
title Probar voces de Piper
cd /d "%~dp0"

rem Usa el mismo Python que iniciar-piper.bat. Prueba primero el que YA tenga
rem Piper instalado (runtime portable o venv); si ninguno lo tiene, intenta
rem instalarlo en el que exista. Si no hay ninguno, avisa.

set "RP=%~dp0assets\piper\runtime\python.exe"
set "VPY=%~dp0assets\piper\venv\Scripts\python.exe"
set "PY="

if exist "%RP%" "%RP%" -c "import piper" >nul 2>&1 && set "PY=%RP%"
if not defined PY if exist "%VPY%" "%VPY%" -c "import piper" >nul 2>&1 && set "PY=%VPY%"

if not defined PY (
    if exist "%VPY%" (
        set "PY=%VPY%"
    ) else if exist "%RP%" (
        set "PY=%RP%"
    )
)
if not defined PY goto :needpiper

echo Usando Python: %PY%
"%PY%" -c "import piper" >nul 2>&1 || (
    echo Piper no esta instalado en ese Python. Instalando piper-tts...
    "%PY%" -m pip install piper-tts || goto :errpip
)

"%PY%" generar-muestras-voces.py %*
if errorlevel 1 goto :errvoices
start "" "probar-voces.html"
echo.
echo Listo: se abrio la pagina con las muestras. Escuchalas y elegi una.
pause
goto :eof

:needpiper
echo.
echo Piper todavia no esta preparado en esta PC.
echo Ejecuta primero iniciar-piper.bat una vez (prepara Piper y la voz)
echo y despues volve a ejecutar probar-voces.bat.
pause
goto :eof

:errpip
echo.
echo Algo fallo al instalar Piper (pip install piper-tts).
echo Cerra esta ventana, borra la carpeta assets\piper\runtime si existe,
echo ejecuta iniciar-piper.bat hasta que quede abierto sin errores
echo y despues volve a ejecutar probar-voces.bat.
pause
goto :eof

:errvoices
echo.
echo Algo fallo: no se pudo generar ninguna muestra de voz.
echo Revisa la conexion a internet (las voces se bajan de huggingface.co)
echo y manda una foto de las lineas de arriba si sigue fallando.
pause
goto :eof
