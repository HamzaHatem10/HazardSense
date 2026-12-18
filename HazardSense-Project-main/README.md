# HazardSense — AI Industrial Safety Portal

A web portal for real-time PPE compliance monitoring. A YOLOv8 model detects helmets, vests, gloves,
goggles, masks, people and falls, flags violations (no helmet, no vest, fall, ...) on live webcam or
uploaded video, and raises alerts.

The project has two parts that run side by side:

| Part | Folder | What it is |
|---|---|---|
| Web app | `HazardSense-Project-main/` | React + Vite + TypeScript portal (port 3000) |
| AI server | `../ml/` | Python FastAPI server running the YOLOv8 model on the GPU (port 8000) |

The web app works without the AI server too: the video shows a **DEMO** badge and sample detections.
With the AI server running, the badge says **AI LIVE** and every box comes from the model.

## Running it

**Prerequisites:** Node.js 20+ and the Python environment in `ml/.venv` (already set up on the
development laptop: Python 3.13, PyTorch 2.11 with CUDA 12.8, Ultralytics).

1. **AI server:** double-click `ml\server.cmd`
   (or `ml\.venv\Scripts\python.exe ml\server.py`). It is ready when it prints `model ready`.
2. **Web app:** in this folder:
   ```
   npm install
   npm run dev
   ```
   Or double-click `start-web.cmd`. If PowerShell says "npm.ps1 cannot be loaded because running scripts
   is disabled", type `npm.cmd run dev` instead (same thing, not blocked).
3. Open http://localhost:3000 and sign in with one of the quick-role buttons (Admin, Manager, Supervisor).

The web app forwards `/api/*` requests to the AI server (see `vite.config.ts`).

Other commands: `npm test` (tests), `npm run lint` (type-check), `npm run build` (production build).

## How the AI is wired in

- `src/components/CameraFeedPanel.tsx` sends frames from the webcam / uploaded video / still feed to
  `POST /api/detect` and draws the returned boxes.
- `src/ai/safetyModel.ts` maps the model's 13 classes to labels (English + Arabic) and to portal
  alert categories.
- `src/App.tsx` turns real violations (`NO-Hardhat`, `NO-Safety Vest`, `Fall-Detected`) into alerts,
  respecting each rule's on/off switch and confidence threshold in **Zones & Rules**, at most one
  alert per type per minute.
- **Settings → AI Model & Fine-tuning** shows which model is loaded and the training progress, with
  Pause / Resume buttons.

## Where the data is saved

- Incidents, alerts, rules, zones, clips, snapshots, chat and settings are saved in a **SQLite
  database**, `ml/hazardsense.db`, run by the AI server (`ml/store.py`, endpoints under `/api/store`).
  Every browser that uses the same server sees the same data; changes from another browser show up
  within about 2 seconds.
- Each browser also keeps a copy in localStorage, so the app still works while the AI server is off.
  Changes made then are saved to the database once the server is back.
- Language, theme and the signed-in session stay per browser (accounts themselves are in the database, see below).
- The first browser to connect to an empty database fills it with its own data. To start over,
  stop the server and delete `ml/hazardsense.db` (plus `-wal` / `-shm` files if present).
- Captured snapshot pictures are stored once each in the `images` table (real image bytes) and the
  data only keeps a short link, `/api/images/<id>`, so saves stay small and a picture is only
  downloaded when it is on screen. Pictures no longer used (e.g. of a deleted incident) are removed.
  The pictures need the AI server running to show.
- Open the file with [DB Browser for SQLite](https://sqlitebrowser.org/) to look inside (use
  *Open Database Read Only* so it can't lock the file): the `incidents` and `alerts` views show one
  row per item with a `snapshot` column; select a snapshot cell and the *Edit Database Cell* panel
  shows the picture. `records` holds every item as JSON.
- If two people change the same list at the same moment, the later save wins.

## User accounts

- Accounts live in the same database (`ml/auth.py`, endpoints under `/api/auth`): the `users` table
  (email, name, role, password hash, created / last sign-in time) and the `sessions` table (one row
  per signed-in browser). Passwords are stored only as salted scrypt hashes, and sessions only as a
  hash of the browser's token, so the database file can't be used to sign in.
- **Create an account** on the login page (*Don't have an account? Create one*): name, email,
  password (8+ characters) and role, Supervisor or Safety Manager. Admin accounts can't be self-created.
- Demo accounts, created when the users table is new: `admin@`, `manager@` and `supervisor@hazardsense.io`,
  all with the password `HazardSense2026!` (also what the *Quick role sign-in* buttons use). Deleting one
  on the Users page is permanent.
- **Users page** (sidebar, Admins only): every account with its role and last sign-in. Admins can add
  users (any role, including Admin, with a starting password), change roles, reset passwords (signs that
  user out everywhere) and delete accounts. There is always at least one Admin, and an Admin can't
  delete their own account. The server checks the Admin role itself, not just the page.
- **Settings → My account** (everyone): change your name, or your password (needs the current one;
  other browsers signed in to your account are signed out).
- *Remember me* keeps you signed in for 30 days; without it, until the browser closes (12 hours at most).
  Signing out ends the session on the server too.
- Signing in needs the AI server running. If it stops while you're signed in, the app keeps working
  offline with your saved profile.
- *Forgot password* doesn't send emails in this version: an Admin resets the password on the Users page.

## The model

- Base model: [SafetyVision YOLOv8 v2](https://huggingface.co/ayushgupta7777/safetyvision-yolov8)
  (YOLOv8s, 13 classes, AGPL-3.0).
- Fine-tuned for 30 epochs on two Kaggle datasets merged into the model's 13 classes
  (`ml/prepare_dataset.py`):
  [shlokraval/ppe-dataset-yolov8](https://www.kaggle.com/datasets/shlokraval/ppe-dataset-yolov8) (CC BY 4.0) and
  [aiotthien/personal-protection-equipment-datasets](https://www.kaggle.com/datasets/aiotthien/personal-protection-equipment-datasets).
- Round 2 continued from round 1's weights for 12 epochs, adding
  [Ultralytics Construction-PPE](https://docs.ultralytics.com/datasets/detect/construction-ppe)
  (Ultralytics team, CC BY 4.0; boots/forklift classes dropped, classes renamed to the model's) for more
  vest / no-vest examples. Training images with a missing vest are repeated 3x. Construction-PPE's 200
  validation images are kept out of training as an extra test set. Output: `ml/runs/hazardsense_v2/`.
- Round 3 continued from round 2's weights for 12 epochs, adding two face-mask datasets,
  [techzizou/labeled-mask-dataset-yolo-darknet](https://www.kaggle.com/datasets/techzizou/labeled-mask-dataset-yolo-darknet) (CC0) and
  [andrewmvd/face-mask-detection](https://www.kaggle.com/datasets/andrewmvd/face-mask-detection) (CC0; images with a
  wrongly worn mask left out), plus the ndomalau PPE dataset (CC BY 4.0) for more vest / no-vest examples.
  New images that were near-copies of existing test, validation or training images (1,719, listed in
  `ml/datasets/raw/round3_duplicates.json`) are left out. Mask-missing training images are repeated 2x.
  10% of each mask dataset and ndomalau's own test split are kept out as extra test sets. Output: `ml/runs/hazardsense_v3/`.
  `ml/runs/current_run.txt` names the round that `status.cmd`, `pause.cmd`, `resume.cmd` and `compare.cmd` use.
- `ml/runs/use_model.txt`, if present, names the weights the AI server uses (currently round 3:
  1.2 points below rounds 1–2 on the original test split, but better on every new-source test set). Delete it
  to go back to the automatic choice below. Changing it takes effect on the next detection, no restart.
- Otherwise the AI server uses the latest round's weights only once that round has finished and scored better
  than its starting model. Before that it uses round 1's `ml/runs/hazardsense/weights/best.pt`, and
  without that the original `ml/weights/safetyvision_v2.pt`.

Results on the held-out test split (4,306 images, 640 px) — full tables in `ml/results/comparison.md`,
or double-click `ml\report.cmd` for the same results as a page with charts:

| | Original | Fine-tuned |
|---|---|---|
| mAP@0.5 | 0.590 | **0.796** |
| mAP@0.5:0.95 | 0.345 | **0.525** |
| Precision | 0.552 | **0.708** |
| Recall | 0.635 | **0.848** |

These are in-domain scores; see the caveats in `ml/results/comparison.md`.

## Training (in `ml/`)

| Action | Command |
|---|---|
| Start / resume training | `resume.cmd` (runs in the background, keeps the laptop awake) |
| Pause after the current epoch | `pause.cmd` |
| Epoch, time left, accuracy | `status.cmd` (or `status.cmd --watch`) |
| Compare original vs fine-tuned | `compare.cmd` → `results\comparison.md` + `results\comparison.html` |
| Open the results as a readable page with charts | `report.cmd` |
| Rebuild the merged dataset | `.venv\Scripts\python.exe prepare_dataset.py` |
| Train again from scratch | `.venv\Scripts\python.exe train.py --fresh` |

Settings that matter on a 16 GB Windows laptop (all already set in `ml/train.py`): no frozen layers,
gentle warm-up, 2 data-loading workers with validation in the main process, and no pinned memory.
Each of these fixed a crash or a broken model during development; the comments in `train.py` explain why.
