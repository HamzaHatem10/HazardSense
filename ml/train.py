"""Fine-tune SafetyVision v2 on the merged HazardSense dataset — pausable and resumable.

Start or resume (same command; it picks up from the last saved epoch):
    .venv\\Scripts\\python train.py
Pause:   .venv\\Scripts\\python pause.py   (or the Pause button in the web app)
Status:  .venv\\Scripts\\python status.py  (time left, epoch, mAP)

Pausing waits for the current epoch to finish and be saved, then exits, so no
training progress is lost. Closing the window / Ctrl+C also works, but loses the
partially finished epoch.
"""
from __future__ import annotations

import os

# Must be set before numpy/scipy load Intel's Fortran runtime: otherwise a console "close" event
# (e.g. the app that launched us restarting) makes it abort training with
# "forrtl: error (200): program aborting due to window-CLOSE event".
os.environ.setdefault("FOR_DISABLE_CONSOLE_CTRL_HANDLER", "1")

import argparse
import ctypes
import shutil
import sys
import time
import traceback
from pathlib import Path

import training_state as ts

DEFAULTS = dict(
    epochs=30,
    imgsz=640,
    batch=16,
    # Each loader worker is a separate process with its own copy of PyTorch's CUDA DLLs.
    # 4 workers (8 during validation) ran Windows out of page-file memory on 16 GB RAM.
    workers=2,
    # Do NOT freeze layers: frozen layers still update their BatchNorm statistics but can't
    # adapt to them, which collapsed this model (mAP50 0.52 -> 0.01 even with lr=0).
    freeze=0,
    optimizer="SGD",
    lr0=0.002,
    lrf=0.1,
    cos_lr=True,
    # Ultralytics' default warm-up starts the bias learning rate at 0.1 (made for training from
    # scratch). On this already-trained model that wiped out detection (mAP50 0.60 -> 0.03).
    warmup_epochs=1,
    warmup_bias_lr=0.0,
    warmup_momentum=0.9,
    patience=10,
    close_mosaic=5,
    amp=True,
    cache=False,
    plots=True,
)


class Progress:
    """Ultralytics callbacks that keep status.json current and handle pause requests."""

    def __init__(self, fresh: bool):
        prev = {} if fresh else ts.read_status()
        self.epoch_times: list[float] = list(prev.get("epochTimes", []))
        # Older versions counted sleep as training time; cap at the measured epochs + 10 min.
        self.active_seconds = min(float(prev.get("trainSeconds", 0.0)), sum(self.epoch_times) + 600)
        self.last_tick = time.time()
        self.best_map50 = prev.get("bestMap50")
        self.baseline_map50 = prev.get("baselineMap50")
        self.session_start = time.time()
        self.epoch_start = time.time()
        self.batch = 0
        self.batches = 0
        self.val_batches = 0
        self.epochs = 0
        self.epoch = 0
        self.sec_per_batch: float | None = None
        self.last_batch_t = None
        self.last_write = 0.0
        self.metrics: dict = prev.get("metrics", {})
        self.state = "starting"

    # ---- helpers
    MAX_GAP = 300  # a longer silence than this is the laptop sleeping, not training

    def tick(self) -> None:
        """Count only active training time. A sleep gap is excluded from the total and pushed
        out of the current epoch's duration so it doesn't inflate the time-left estimate."""
        now = time.time()
        gap = now - self.last_tick
        if gap <= self.MAX_GAP:
            self.active_seconds += gap
        else:
            self.epoch_start = min(self.epoch_start + gap, now)
            if self.last_batch_t is not None:
                self.last_batch_t = min(self.last_batch_t + gap, now)
        self.last_tick = now

    def eta(self) -> float | None:
        if not self.batches:
            return None
        if self.epoch_times:
            per_epoch = sum(self.epoch_times[-5:]) / len(self.epoch_times[-5:])
        elif self.sec_per_batch:
            # Validation batches are twice as big but forward-only: roughly 0.7x a training batch.
            per_epoch = self.sec_per_batch * (self.batches + 0.7 * self.val_batches)
        else:
            return None
        frac_left_this_epoch = (self.batches - self.batch) / self.batches
        epochs_after = max(0, self.epochs - self.epoch - 1)
        return (frac_left_this_epoch + epochs_after) * per_epoch

    def write(self, force: bool = False, **extra):
        self.tick()
        now = time.time()
        if not force and now - self.last_write < 2:
            return
        self.last_write = now
        ts.write_status(
            {
                "state": self.state,
                "epoch": self.epoch + 1,  # 1-based for humans
                "epochs": self.epochs,
                "batch": self.batch,
                "batches": self.batches,
                "secPerBatch": self.sec_per_batch,
                "epochTimes": self.epoch_times,
                "etaSeconds": self.eta(),
                "trainSeconds": self.active_seconds,
                "metrics": self.metrics,
                "bestMap50": self.best_map50,
                "baselineMap50": self.baseline_map50,
                "pid": os.getpid(),
                **extra,
            }
        )

    # ---- callbacks
    def on_train_start(self, trainer):
        self.epochs = trainer.epochs
        self.batches = len(trainer.train_loader)
        loader = getattr(trainer, "test_loader", None)
        self.val_batches = len(loader) if loader is not None else 0
        self.epoch = trainer.start_epoch
        self.state = "training"
        self.write(force=True)

    def on_train_epoch_start(self, trainer):
        self.epoch = trainer.epoch
        self.batch = 0
        self.epoch_start = time.time()
        self.last_batch_t = None
        self.write(force=True)

    def on_train_batch_end(self, trainer):
        self.batch += 1
        self.tick()  # before measuring: removes a sleep gap from last_batch_t
        now = time.time()
        if self.last_batch_t is not None:
            dt = now - self.last_batch_t
            self.sec_per_batch = dt if self.sec_per_batch is None else 0.95 * self.sec_per_batch + 0.05 * dt
        self.last_batch_t = now
        if ts.PAUSE_FLAG.exists() and self.state == "training":
            self.state = "pausing"
        self.write()

    def capture_metrics(self, trainer):
        m = trainer.metrics or {}
        self.metrics = {
            "map50": m.get("metrics/mAP50(B)"),
            "map5095": m.get("metrics/mAP50-95(B)"),
            "precision": m.get("metrics/precision(B)"),
            "recall": m.get("metrics/recall(B)"),
        }
        if self.metrics["map50"] is not None:
            self.best_map50 = max(self.best_map50 or 0.0, self.metrics["map50"])

    def on_fit_epoch_end(self, trainer):
        self.epoch_times.append(time.time() - self.epoch_start)
        self.capture_metrics(trainer)
        self.batch = self.batches
        self.write(force=True)

    def on_model_save(self, trainer):
        # last.pt for this epoch is on disk now — safe point to pause.
        final_epoch = trainer.epoch + 1 >= trainer.epochs
        if ts.PAUSE_FLAG.exists() and not final_epoch:
            self.epoch_times.append(time.time() - self.epoch_start)
            self.capture_metrics(trainer)  # validation already ran for this epoch
            self.state = "paused"
            self.epoch = trainer.epoch + 1  # next epoch to run
            self.batch = 0
            ts.PAUSE_FLAG.unlink(missing_ok=True)
            self.write(force=True, pausedAt=time.time())
            print(f"\n[HazardSense] Paused after epoch {trainer.epoch + 1}/{trainer.epochs}. "
                  "Run resume.py (or train.py) to continue.", flush=True)
            ts.PID_FILE.unlink(missing_ok=True)
            sys.stdout.flush()
            os._exit(0)

    def on_train_end(self, trainer):
        self.state = "finished"
        self.write(force=True, finishedAt=time.time())


def ensure_train_yaml(n_val: int = 3000) -> Path:
    """Dataset yaml for training: same data, but validation each epoch uses a fixed random
    sample of the val split (the full 8.4k images took ~7 min per epoch)."""
    import random

    import yaml

    merged = ts.DATA_YAML.parent
    out = merged / "train.yaml"
    if out.exists():
        return out
    val_files = sorted((merged / "images" / "val").iterdir())
    random.Random(0).shuffle(val_files)
    (merged / "val_subset.txt").write_text("\n".join(str(p) for p in val_files[:n_val]), encoding="utf-8")
    cfg = yaml.safe_load(ts.DATA_YAML.read_text(encoding="utf-8"))
    cfg["val"] = str(merged / "val_subset.txt")
    out.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return out


def keep_system_awake() -> None:
    """Ask Windows not to sleep while this process runs (same API video players use).
    Released automatically when training exits or pauses. Closing the lid can still sleep."""
    if sys.platform == "win32":
        ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
        ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)


def disable_pinned_memory() -> None:
    """Make Ultralytics' data loaders lighter on memory: no pinned RAM (it crashed validation
    with 'CUDA error: resource already mapped') and no extra worker processes for validation."""
    import ultralytics.data.build as build
    import ultralytics.models.yolo.detect.train as det_train
    import ultralytics.models.yolo.detect.val as det_val

    original = build.build_dataloader

    def build_dataloader(*args, **kwargs):
        kwargs["pin_memory"] = False
        # Validation loaders (shuffle=False) would spawn 2x workers on top of the training
        # workers, which ran Windows out of memory. Run validation in the main process.
        if kwargs.get("shuffle") is False:
            if len(args) >= 3:
                args = (*args[:2], 0, *args[3:])
            else:
                kwargs["workers"] = 0
        return original(*args, **kwargs)

    for mod in (build, det_train, det_val):
        if hasattr(mod, "build_dataloader"):
            mod.build_dataloader = build_dataloader


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--fresh", action="store_true", help="ignore any saved progress and start over")
    ap.add_argument("--name", default=ts.RUN_NAME, help="run name (folder under runs/)")
    ap.add_argument("--epochs", type=int, default=DEFAULTS["epochs"])
    ap.add_argument("--batch", type=int, default=DEFAULTS["batch"])
    ap.add_argument("--imgsz", type=int, default=DEFAULTS["imgsz"])
    ap.add_argument("--fraction", type=float, default=1.0,
                    help="use only the first part of the training set (NOTE: not random)")
    ap.add_argument("--data", default=None, help="dataset yaml (default: merged dataset, 3k val sample)")
    ap.add_argument("--workers", type=int, default=DEFAULTS["workers"],
                    help="data-loading processes; 0 uses the least memory")
    ap.add_argument("--lr0", type=float, default=DEFAULTS["lr0"], help="starting learning rate")
    ap.add_argument("--close-mosaic", type=int, default=DEFAULTS["close_mosaic"],
                    help="turn mosaic augmentation off for the last N epochs")
    args = ap.parse_args()

    if args.name != ts.RUN_NAME:
        ts.configure_run(args.name)

    if not ts.DATA_YAML.exists():
        sys.exit(f"Missing {ts.DATA_YAML}. Run prepare_dataset.py first.")

    other = ts.training_pid()
    if other is not None and other != os.getpid():
        sys.exit(f"Training is already running (PID {other}).")

    status = ts.read_status()
    if args.fresh and ts.RUN_DIR.exists():
        shutil.rmtree(ts.RUN_DIR)
    elif status.get("state") == "finished":
        sys.exit("This run already finished. Use --fresh to train again from scratch.")

    ts.RUN_DIR.mkdir(parents=True, exist_ok=True)
    ts.PID_FILE.write_text(str(os.getpid()))
    ts.PAUSE_FLAG.unlink(missing_ok=True)

    from ultralytics import YOLO

    disable_pinned_memory()
    keep_system_awake()

    resume =ts.LAST_WEIGHTS.exists() and not args.fresh
    progress = Progress(fresh=not resume)
    progress.write(force=True)

    if resume:
        print(f"[HazardSense] Resuming from {ts.LAST_WEIGHTS}", flush=True)
        model = YOLO(str(ts.LAST_WEIGHTS))
        train_kwargs = dict(resume=True)
    else:
        data = args.data or str(ensure_train_yaml())
        start = ts.start_weights()  # original model for round 1, round 1's best.pt after that
        print(f"[HazardSense] Measuring the starting model ({start}) on the validation sample ...", flush=True)
        base = YOLO(str(start)).val(
            data=data, imgsz=args.imgsz, batch=16, workers=0, plots=False, verbose=False
        )
        progress.baseline_map50 = float(base.box.map50)
        progress.write(force=True)
        print(f"[HazardSense] Starting model mAP50 = {progress.baseline_map50:.3f}", flush=True)

        print(f"[HazardSense] Starting fine-tune of {start}", flush=True)
        model = YOLO(str(start))
        train_kwargs = dict(
            DEFAULTS,
            data=data,
            epochs=args.epochs,
            batch=args.batch,
            imgsz=args.imgsz,
            fraction=args.fraction,
            workers=args.workers,
            lr0=args.lr0,
            close_mosaic=args.close_mosaic,
            project=str(ts.RUNS_DIR),
            name=ts.RUN_NAME,
            exist_ok=True,
        )

    for event in ("on_train_start", "on_train_epoch_start", "on_train_batch_end",
                  "on_fit_epoch_end", "on_model_save", "on_train_end"):
        model.add_callback(event, getattr(progress, event))

    try:
        model.train(**train_kwargs)
    except KeyboardInterrupt:
        progress.state = "interrupted"
        progress.write(force=True)
        print("\n[HazardSense] Interrupted. Run resume.py to continue from the last saved epoch.")
    except Exception as exc:  # noqa: BLE001
        progress.state = "error"
        progress.write(force=True, message=f"{type(exc).__name__}: {exc}")
        traceback.print_exc()
        raise
    finally:
        ts.PID_FILE.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
