@echo off
cd /d "%~dp0"
.venv\Scripts\python.exe resume.py
if "%~1"=="" pause
