@echo off
setlocal
cd /d "%~dp0"
set "HOST=127.0.0.1"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 kerak: https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules\qrcode\package.json (
  call npm.cmd install --omit=dev
  if errorlevel 1 (
    echo npm paketlarini o'rnatib bo'lmadi.
    pause
    exit /b 1
  )
)
echo Brauzerda http://127.0.0.1:3000 manzilini oching.
call npm.cmd start
pause
