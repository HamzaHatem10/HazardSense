@echo off
rem Compare the original and fine-tuned models on the test images. Results: results\comparison.md
cd /d "%~dp0"
.venv\Scripts\python.exe compare.py
pause
