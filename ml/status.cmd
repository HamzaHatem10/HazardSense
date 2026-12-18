@echo off
rem Double-click: live view that refreshes every 10 seconds. With arguments (e.g. from a script): passes them on.
cd /d "%~dp0"
if "%~1"=="" (
    .venv\Scripts\python.exe status.py --watch
    pause
) else (
    .venv\Scripts\python.exe status.py %*
)
