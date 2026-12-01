@echo off
cd /d "%~dp0"
if not exist .env (
  echo Open SETUP.cmd first.
  pause
  exit /b 1
)
node index.js
if errorlevel 1 pause
