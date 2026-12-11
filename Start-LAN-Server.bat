@echo off
title AWS DAILY REPORT - Local Network Server
cd /d "%~dp0"
echo Starting AWS DAILY REPORT Local Network Server...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-lan-server.ps1" -Port 8080
pause
