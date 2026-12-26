@echo off
title Smart Agriculture Server Launcher
cd /d "%~dp0"

set "PY=C:\Users\Mallikarjun\AppData\Local\Programs\Python\Python311\python.exe"
if not exist "%PY%" set "PY=python"

netstat -ano | findstr ":5000 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
  echo Smart Agriculture server is already running on http://127.0.0.1:5000
  start "" "http://127.0.0.1:5000/farmer-login"
  exit /b 0
)

echo Starting Smart Agriculture production server...
start "Smart Agri Server (Port 5000)" "%PY%" run_production.py
timeout /t 4 /nobreak >nul
start "" "http://127.0.0.1:5000/farmer-login"
echo Server started in its own window. It will keep running even if you close Antigravity.
