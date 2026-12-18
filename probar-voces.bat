@echo off
title Probar voces de Piper
cd /d %~dp0

rem Usa el mismo Python que iniciar-piper.bat: primero el runtime embebido,
rem despues el venv del sistema. Si no existe, avisa (no instala aparte).

set "RP=%~dp0assets\piper\runtime\python.exe"
set "VPY=%~dp0assets\piper\venv\Scripts\python.exe"
set "PY="
if exist "%RP%" set "PY=%RP%"
if not defined PY if exist "%VPY%" set "PY=%VPY%"
if not defined PY goto :needpiper

"%PY%" -c "import piper_tts" 2>nul || "%PY%" -c "import piper" 2>nul || "%PY%" -m pip install piper-tts || goto :err
"%PY%" generar-muestras-voces.py %*
if errorlevel 1 goto :err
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

:err
echo.
echo Algo fallo. Revisa la conexion a internet o volve a ejecutar iniciar-piper.bat.
pause
goto :eof
