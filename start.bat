@echo off
title Party Prompts
cd /d "%~dp0"
where node >nul 2>nul || (echo. & echo   Node.js is not installed. Get the free LTS version from https://nodejs.org then run this again. & echo. & pause & exit /b)
rem The server opens the host screen in your browser once it is ready.
node server.js --open
pause
