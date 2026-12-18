"""Shared paths and status / pause / resume helpers for the fine-tuning run.

Used by train.py (writes status), server.py (web controls) and the CLI scripts
status.py / pause.py / resume.py.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUNS_DIR = ROOT / "runs"
# runs/current_run.txt names the training round the scripts work on (status, pause, resume,
# compare). Round 1 = "hazardsense"; round 2 (+ Construction-PPE) = "hazardsense_v2";
# round 3 (+ two mask datasets and a second vest dataset) = "hazardsense_v3".
CURRENT_RUN_FILE = RUNS_DIR / "current_run.txt"
FIRST_RUN = "hazardsense"


def _current_run() -> str:
    if os.environ.get("HAZARDSENSE_RUN"):
        return os.environ["HAZARDSENSE_RUN"]
    try:
        return CURRENT_RUN_FILE.read_text(encoding="utf-8").strip() or FIRST_RUN
    except OSError:
        return FIRST_RUN


RUN_NAME = _current_run()
# Round 1's result: the starting point for later rounds, and what the server uses while a later
# round is still training (or if it didn't beat round 1).
ROUND1_BEST = RUNS_DIR / FIRST_RUN / "weights" / "best.pt"
RUN_DIR = RUNS_DIR / RUN_NAME
STATUS_FILE = RUN_DIR / "status.json"
PAUSE_FLAG = RUN_DIR / "PAUSE"
PID_FILE = RUN_DIR / "train.pid"
LOG_FILE = RUN_DIR / "train.log"
LAST_WEIGHTS = RUN_DIR / "weights" / "last.pt"
BEST_WEIGHTS = RUN_DIR / "weights" / "best.pt"
BASE_WEIGHTS = ROOT / "weights" / "safetyvision_v2.pt"
DATA_YAML = ROOT / "datasets" / "merged" / "data.yaml"
PYTHON = ROOT / ".venv" / "Scripts" / "python.exe"


# Training rounds in order. Each later round starts from the round before it.
ROUNDS = [FIRST_RUN, "hazardsense_v2", "hazardsense_v3"]


def round_best(name: str) -> Path:
    return RUNS_DIR / name / "weights" / "best.pt"


def start_weights() -> Path:
    """Weights a fresh run starts from: the previous round's best, else the original."""
    if RUN_NAME in ROUNDS[1:]:
        prev = round_best(ROUNDS[ROUNDS.index(RUN_NAME) - 1])
        if prev.exists():
            return prev
    elif RUN_NAME != FIRST_RUN and ROUND1_BEST.exists():
        return ROUND1_BEST
    return BASE_WEIGHTS


def configure_run(name: str) -> None:
    """Point every path at a different run (used for the short smoke test)."""
    global RUN_NAME, RUN_DIR, STATUS_FILE, PAUSE_FLAG, PID_FILE, LOG_FILE, LAST_WEIGHTS, BEST_WEIGHTS
    RUN_NAME = name
    RUN_DIR = RUNS_DIR / name
    STATUS_FILE = RUN_DIR / "status.json"
    PAUSE_FLAG = RUN_DIR / "PAUSE"
    PID_FILE = RUN_DIR / "train.pid"
    LOG_FILE = RUN_DIR / "train.log"
    LAST_WEIGHTS = RUN_DIR / "weights" / "last.pt"
    BEST_WEIGHTS = RUN_DIR / "weights" / "best.pt"


# ---------------------------------------------------------------- status file
def read_status() -> dict:
    try:
        return json.loads(STATUS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"state": "not_started"}


def write_status(status: dict) -> None:
    """Best effort: a status update must never crash training. On Windows the replace fails
    while another process (status.py, the web server) has status.json open, so retry briefly."""
    try:
        RUN_DIR.mkdir(parents=True, exist_ok=True)
        status["updatedAt"] = time.time()
        tmp = STATUS_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(status, indent=2), encoding="utf-8")
        for _ in range(6):  # at most ~0.3 s: never stall training on a status update
            try:
                os.replace(tmp, STATUS_FILE)
                return
            except PermissionError:
                time.sleep(0.05)
        print("[HazardSense] warning: could not update status.json (file busy); will retry next update", flush=True)
    except OSError as exc:
        print(f"[HazardSense] warning: status update failed: {exc}", flush=True)


# ---------------------------------------------------------------- process
def training_pid() -> int | None:
    """PID of the running train.py, or None if it is not running."""
    try:
        pid = int(PID_FILE.read_text().strip())
    except (OSError, ValueError):
        return None
    try:
        import psutil

        proc = psutil.Process(pid)
        cmd = " ".join(proc.cmdline())
        if proc.is_running() and "train.py" in cmd:
            return pid
    except Exception:  # noqa: BLE001 - process gone / access denied
        pass
    return None


def status_summary() -> dict:
    """Status plus derived fields (running?, live ETA, human-readable text)."""
    s = read_status()
    pid = training_pid()
    s["running"] = pid is not None
    s["pauseRequested"] = PAUSE_FLAG.exists()
    state = s.get("state", "not_started")
    # The process died without saying so (Ctrl+C, closed window, laptop shut down).
    if state in ("training", "pausing", "starting") and pid is None:
        s["state"] = state = "interrupted"
    if state in ("training", "pausing") and s.get("etaSeconds") is not None:
        # Count down between status writes.
        age = max(0.0, time.time() - s.get("updatedAt", time.time()))
        s["etaSeconds"] = max(0.0, s["etaSeconds"] - age)
    if s.get("etaSeconds") is not None:
        s["etaText"] = format_duration(s["etaSeconds"])
        s["finishAt"] = time.strftime("%a %d %b %H:%M", time.localtime(time.time() + s["etaSeconds"]))
    if s.get("trainSeconds") is not None:
        s["trainText"] = format_duration(s["trainSeconds"])
    s["resumable"] = LAST_WEIGHTS.exists() and state not in ("finished",)
    return s


def request_pause() -> dict:
    if training_pid() is None:
        return {"ok": False, "message": "Training is not running."}
    RUN_DIR.mkdir(parents=True, exist_ok=True)
    PAUSE_FLAG.write_text(str(time.time()))
    s = read_status()
    if s.get("state") == "training":
        s["state"] = "pausing"
        write_status(s)
    return {
        "ok": True,
        "message": "Pause requested. Training stops as soon as the current epoch is saved.",
    }


def start_training_process(extra_args: list[str] | None = None) -> dict:
    if training_pid() is not None:
        return {"ok": False, "message": "Training is already running."}
    if read_status().get("state") == "finished":
        return {"ok": False, "message": "Training already finished."}
    if not DATA_YAML.exists():
        return {"ok": False, "message": f"Dataset not prepared: {DATA_YAML} missing. Run prepare_dataset.py."}
    PAUSE_FLAG.unlink(missing_ok=True)
    RUN_DIR.mkdir(parents=True, exist_ok=True)
    log = open(LOG_FILE, "a", encoding="utf-8")  # noqa: SIM115 - handed to the child
    flags = 0
    if sys.platform == "win32":
        # CREATE_NO_WINDOW alone: a hidden console that the venv launcher's child python inherits.
        # (With DETACHED_PROCESS, Windows ignores CREATE_NO_WINDOW and the child opened a blank,
        # closable terminal window — closing it killed training.)
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW
    env = dict(
        os.environ,
        HAZARDSENSE_RUN=RUN_NAME,
        PYTHONUNBUFFERED="1",
        FOR_DISABLE_CONSOLE_CTRL_HANDLER="1",  # see train.py: stops "forrtl ... window-CLOSE" aborts
    )
    popen_args = dict(
        args=[str(PYTHON), str(ROOT / "train.py"), *(extra_args or [])],
        cwd=str(ROOT),
        stdout=log,
        stderr=subprocess.STDOUT,
        stdin=subprocess.DEVNULL,
        env=env,
    )
    try:
        # Leave the launching app's job object, so training survives that app closing/restarting.
        proc = subprocess.Popen(creationflags=flags | subprocess.CREATE_BREAKAWAY_FROM_JOB, **popen_args)
    except (OSError, AttributeError):
        proc = subprocess.Popen(creationflags=flags, **popen_args)
    return {"ok": True, "pid": proc.pid, "message": f"Training started in the background (log: {LOG_FILE})."}


# ---------------------------------------------------------------- formatting
def format_duration(seconds: float) -> str:
    seconds = int(max(0, seconds))
    d, rem = divmod(seconds, 86400)
    h, rem = divmod(rem, 3600)
    m, _ = divmod(rem, 60)
    if d:
        return f"{d}d {h}h {m}m"
    if h:
        return f"{h}h {m}m"
    return f"{m}m" if m else "<1m"
