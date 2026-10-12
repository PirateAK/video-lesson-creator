@echo off
setlocal
title Video Lesson Creator
echo ================================================
echo    Video Lesson Creator - setup and run
echo ================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [X] Git is not installed. Install it from https://git-scm.com/download/win
  echo     then run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js / npm is not installed. Install the LTS from https://nodejs.org
  echo     then run this file again.
  pause
  exit /b 1
)

if exist video-lesson-creator (
  echo Folder already exists - reusing it. To update, run:  git -C video-lesson-creator pull
) else (
  echo Cloning the tool from GitHub...
  echo ^(A browser sign-in window may appear - the repo is private.^)
  git clone https://github.com/PirateAK/video-lesson-creator
  if errorlevel 1 (
    echo [X] Clone failed - check your GitHub sign-in or internet connection.
    pause
    exit /b 1
  )
)

cd video-lesson-creator

echo.
echo Installing dependencies - the first run takes a minute...
call npm install
if errorlevel 1 (
  echo [X] npm install failed.
  pause
  exit /b 1
)

echo.
echo Starting the tool - opening http://localhost:3032
echo ^(Keep this window open. Stop the tool with Ctrl+C.^)
echo.
timeout /t 4 /nobreak >nul
start "" http://localhost:3032
npx vite --port 3032

echo.
echo Tool stopped.
pause
