# HazardSense

AI-powered real-time safety monitoring for industrial workspaces (graduation project).

| Folder | What it is |
|---|---|
| [`HazardSense-Project-main/`](HazardSense-Project-main/) | React + TypeScript web portal (port 3000). **Start here: its README explains setup, accounts, the model and training.** |
| [`ml/`](ml/) | Python FastAPI AI server with the fine-tuned YOLOv8 model, SQLite data store and training scripts (port 8000) |
| [`HazardSense_BRD_v0.2.docx`](HazardSense_BRD_v0.2.docx) | Business Requirements Document |

## What's in the repo and what isn't

- **Model weights included:** the original SafetyVision v2 model (`ml/weights/safetyvision_v2.pt`) and the best
  weights of each fine-tuning round (`ml/runs/hazardsense*/weights/best.pt`). Round 3 is the one the server uses
  (`ml/runs/use_model.txt`). Results of all rounds: `ml/results/comparison.html`.
- **Not included:** the training datasets (about 9 GB; `ml/download_all.cmd` downloads them again), the Python
  environment `ml/.venv`, `node_modules`, and the database `ml/hazardsense.db` (created automatically, with the
  demo accounts, the first time the AI server runs).
