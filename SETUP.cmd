@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 LTS, then run SETUP.cmd again.
  pause
  exit /b 1
)
call npm ci --include=optional
if errorlevel 1 goto failed
node scripts/setup-env.js
if errorlevel 1 goto failed
notepad .env
echo Save your MongoDB, bot and admin environment values. Vercel setup: README.md
pause
exit /b 0
:failed
echo Setup failed. See the error above.
pause
exit /b 1
