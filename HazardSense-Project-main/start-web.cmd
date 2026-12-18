@echo off
rem Starts the HazardSense website (double-click). Open http://localhost:3000 once it says "ready".
rem Uses npm.cmd, so it works even when PowerShell blocks npm.ps1 (execution policy).
cd /d "%~dp0"
call npm.cmd run dev
pause
