@echo off
rem Build the easy-to-read results page from results\comparison.json and open it.
cd /d "%~dp0"
.venv\Scripts\python.exe report.py
if errorlevel 1 (
    if "%~1"=="" pause
    exit /b 1
)
start "" "results\comparison.html"
