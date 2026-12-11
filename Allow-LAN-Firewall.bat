@echo off
title Allow AWS DAILY REPORT Port 8080 in Windows Firewall
echo ==================================================================
echo  Opening TCP Port 8080 (Private/Domain Networks) for LAN Sharing
echo ==================================================================
echo.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting Administrator permission to add Windows Firewall rule...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

netsh advfirewall firewall delete rule name="AWS Daily Report LAN Server (Port 8080)" >nul 2>&1
netsh advfirewall firewall add rule name="AWS Daily Report LAN Server (Port 8080)" dir=in action=allow protocol=TCP localport=8080 profile=private,domain
if %errorlevel% equ 0 (
  echo.
  echo SUCCESS! Port 8080 is now open for laptops and mobile phones on your local Wi-Fi/LAN.
) else (
  echo.
  echo Could not add firewall rule automatically. You can allow PowerShell when Windows Firewall prompts you.
)
echo.
pause
