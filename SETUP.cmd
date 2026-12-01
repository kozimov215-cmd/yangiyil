@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or newer, then run SETUP.cmd again.
  pause
  exit /b 1
)
call npm ci
if errorlevel 1 goto failed
node -e "require('canvas')" >nul 2>&1
if errorlevel 1 (
  call npm rebuild canvas --foreground-scripts
  if errorlevel 1 goto failed
)
node scripts/setup-env.js
if errorlevel 1 goto failed
notepad .env
echo Save BOT_TOKEN, ADMIN_IDS and MONGODB_URI in .env, then open START.cmd.
pause
exit /b 0
:failed
echo Setup failed. See the error above.
pause
exit /b 1
