@echo off
rem Downloads everything the AI part needs. Safe to stop and re-run: it resumes where it left off.
cd /d "%~dp0"
if not exist wheels mkdir wheels
if not exist weights mkdir weights
if not exist datasets\raw mkdir datasets\raw

echo [1/5] SafetyVision v2 model weights (22 MB)
powershell -NoProfile -ExecutionPolicy Bypass -File fetch.ps1 -Url "https://huggingface.co/ayushgupta7777/safetyvision-yolov8/resolve/main/v2/best.pt" -Out weights\safetyvision_v2.pt -Size 22547434 || goto :fail

echo [2/5] Dataset: aiotthien/personal-protection-equipment-datasets (95 MB)
powershell -NoProfile -ExecutionPolicy Bypass -File fetch.ps1 -Url "https://www.kaggle.com/api/v1/datasets/download/aiotthien/personal-protection-equipment-datasets" -Out datasets\raw\ppe_aiot.zip -Size 95277587 || goto :fail

echo [3/5] PyTorch for CUDA 12.8 (2.6 GB)
powershell -NoProfile -ExecutionPolicy Bypass -File fetch.ps1 -Url "https://download-r2.pytorch.org/whl/cu128/torch-2.11.0%%2Bcu128-cp313-cp313-win_amd64.whl" -Out "wheels\torch-2.11.0+cu128-cp313-cp313-win_amd64.whl" -Size 2753196039 || goto :fail
powershell -NoProfile -ExecutionPolicy Bypass -File fetch.ps1 -Url "https://download.pytorch.org/whl/cu128/torchvision-0.26.0%%2Bcu128-cp313-cp313-win_amd64.whl" -Out "wheels\torchvision-0.26.0+cu128-cp313-cp313-win_amd64.whl" || goto :fail

echo [4/5] Installing PyTorch into .venv
.venv\Scripts\python.exe -m pip install --no-deps wheels\torch-2.11.0+cu128-cp313-cp313-win_amd64.whl wheels\torchvision-0.26.0+cu128-cp313-cp313-win_amd64.whl || goto :fail
.venv\Scripts\python.exe -m pip install --resume-retries 50 --retries 20 --timeout 60 filelock typing-extensions sympy networkx jinja2 fsspec setuptools || goto :fail

echo [5/5] Dataset: shlokraval/ppe-dataset-yolov8 (2.5 GB)
powershell -NoProfile -ExecutionPolicy Bypass -File fetch.ps1 -Url "https://www.kaggle.com/api/v1/datasets/download/shlokraval/ppe-dataset-yolov8" -Out datasets\raw\ppe_yolov8.zip -Size 2520479726 || goto :fail

.venv\Scripts\python.exe -c "import torch; print('PyTorch', torch.__version__, '| GPU:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NOT FOUND')"
echo.
echo All downloads finished.
pause
exit /b 0

:fail
echo.
echo A download failed (probably the internet connection). Just run download_all.cmd again - it resumes.
pause
exit /b 1
