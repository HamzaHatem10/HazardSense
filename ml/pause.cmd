@echo off
cd /d "%~dp0"
.venv\Scripts\python.exe pause.py
if "%~1"=="" pause
