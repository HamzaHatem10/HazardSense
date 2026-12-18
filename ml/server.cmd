@echo off
cd /d "%~dp0"
netstat -ano | findstr /r /c:"127\.0\.0\.1:8000 .*LISTENING" /c:"0\.0\.0\.0:8000 .*LISTENING" >nul
if not errorlevel 1 (
    echo The AI server is already running ^(something is using port 8000^).
    echo Close the other server window first, or just use the one that is already running.
    if "%~1"=="" pause
    exit /b 1
)
.venv\Scripts\python.exe server.py
if "%~1"=="" pause
