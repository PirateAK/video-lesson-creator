@echo off
setlocal
title Video Lesson Creator
cd /d "%~dp0"
echo ================================================
echo    Video Lesson Creator - running from stick
echo ================================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js / npm is not installed on this machine.
  echo     Install the LTS from https://nodejs.org once, then run this file again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies - one time, needs internet...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [X] npm install failed.
    pause
    exit /b 1
  )
)

echo.
echo Starting the tool - opening http://localhost:3032
echo ^(Keep this window open. Stop with Ctrl+C.^)
echo.
timeout /t 3 /nobreak >nul
start "" http://localhost:3032
npx vite --port 3032

echo.
echo Tool stopped.
pause
