@echo off
rem Opens tryAPL with the Dyalog APL of this computer. Close the window to stop it.
setlocal
if not defined DYALOG for /d %%d in ("%ProgramFiles%\Dyalog\Dyalog APL*Unicode") do if exist "%%~d\dyascript.exe" set "DYALOG=%%~d"
if not exist "%DYALOG%\dyascript.exe" (
  echo Dyalog APL is not installed. It is free for personal use: https://www.dyalog.com/downloads/
  pause
  exit /b 1
)
for %%d in ("%~dp0..") do set "TRYAPL=%%~fd"
title tryAPL with Dyalog
"%DYALOG%\dyascript.exe" "DYALOG=%DYALOG%" "WSPATH=%DYALOG%\ws" -script "%~dp0server.apls"
if errorlevel 1 pause
