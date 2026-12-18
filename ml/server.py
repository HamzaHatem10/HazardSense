"""HazardSense AI server: runs the SafetyVision YOLOv8 model and exposes training controls.

Run:  .venv\\Scripts\\python server.py      (listens on http://127.0.0.1:8000)

Endpoints
  GET  /api/health              model info
  POST /api/detect              body = JPEG/PNG bytes -> detections (normalized 0..1 boxes)
  GET  /api/training/status     progress, ETA, state of the fine-tuning run
  POST /api/training/pause      pause after the current epoch is saved
  POST /api/training/resume     start / resume fine-tuning in the background
  GET  /api/store               version of every saved collection (the app polls this)
  GET  /api/store/{name}        a saved collection (incidents, alerts, rules, zones, ...)
  PUT  /api/store/{name}        body = {"value": ...} -> save it (SQLite, see store.py)
  GET  /api/images/{id}         a saved snapshot picture (pictures are stored once, data links to them)
  POST /api/auth/signup|login|logout, GET /api/auth/me   user accounts (see auth.py)
"""
from __future__ import annotations

import io
import os
import threading
import time
from contextlib import asynccontextmanager

import numpy as np
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from PIL import Image

import auth
import store
import training_state as ts

_model = None
_model_path = None
_model_lock = threading.Lock()


@asynccontextmanager
async def lifespan(_app):
    """Load the model and run one dummy frame so the first real request is fast.
    Skipped while fine-tuning runs: PyTorch needs ~3 GB and memory pressure crashed training."""
    if ts.training_pid() is None:
        with _model_lock:
            get_model().predict(np.zeros((640, 640, 3), dtype=np.uint8), verbose=False)
        print(f"[HazardSense] model ready: {_model_path}", flush=True)
    else:
        print("[HazardSense] training is running: model loads on the first detection request", flush=True)
    yield


app = FastAPI(title="HazardSense AI", lifespan=lifespan)
app.include_router(store.router)  # shared app data (SQLite): incidents, alerts, rules, zones, ...
app.include_router(auth.router)  # user accounts: sign up, sign in, sign out (same SQLite file)


MODEL_CHOICE = ts.RUNS_DIR / "use_model.txt"  # optional: path of the weights to use, chosen by hand


def _pick_weights() -> str:
    env = os.environ.get("HAZARDSENSE_WEIGHTS")
    if env:
        return env
    # A model picked by hand (e.g. round 2: about the same validation score as round 1 but much
    # better on new sources). Checked on every request, so editing the file switches without a restart.
    try:
        chosen = MODEL_CHOICE.read_text(encoding="utf-8").strip()
        if chosen:
            path = (ts.ROOT / chosen).resolve()
            if path.exists():
                return str(path)
            print(f"[HazardSense] {MODEL_CHOICE.name} names a missing file ({chosen}); using the automatic choice", flush=True)
    except OSError:
        pass
    # Use the current round's model only once training has finished AND it beat its starting model
    # (the original for round 1, round 1's model for round 2). Until then, use the best model so far.
    status = ts.read_status()
    best, base = status.get("bestMap50"), status.get("baselineMap50")
    if (
        status.get("state") == "finished"
        and ts.BEST_WEIGHTS.exists()
        and best is not None
        and (base is None or best > base)
    ):
        return str(ts.BEST_WEIGHTS)
    return str(ts.start_weights())


def get_model():
    global _model, _model_path
    wanted = _pick_weights()
    if _model is None or wanted != _model_path:
        from ultralytics import YOLO

        _model = YOLO(wanted)
        _model_path = wanted
    return _model


def _short(path: str) -> str:
    """'runs/hazardsense_v2/weights/best.pt' -> 'hazardsense_v2/best.pt' (every round's file is best.pt)."""
    p = os.path.normpath(path).split(os.sep)
    return f"{p[-3]}/{p[-1]}" if len(p) >= 4 and p[-2] == "weights" and p[-4] == "runs" else p[-1]


@app.get("/api/health")
def health():
    # Never load the model just to report health (the Settings page polls this every 5 s).
    if _model is None:
        return {
            "ok": True,
            "weights": _short(_pick_weights()),
            "device": "not loaded yet",
            "trainingRunning": ts.training_pid() is not None,
        }
    import torch

    return {
        "ok": True,
        "weights": _short(_model_path),
        "weightsPath": _model_path,
        "classes": _model.names,
        "device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
        "trainingRunning": ts.training_pid() is not None,
    }


PAD_FACTOR = 2  # the zoomed-out pass: the frame shrunk to half size in the middle of a grey canvas


def _padded(arr: np.ndarray, factor: int) -> np.ndarray:
    h, w = arr.shape[:2]
    canvas = np.full((h * factor, w * factor, 3), 114, dtype=arr.dtype)
    y0, x0 = (h * factor - h) // 2, (w * factor - w) // 2
    canvas[y0 : y0 + h, x0 : x0 + w] = arr
    return canvas


def _merge(results, w: int, h: int, factor: int, iou: float = 0.5):
    """Combine the normal pass and the zoomed-out pass into one set of boxes (per-class NMS)."""
    import torch
    from torchvision.ops import batched_nms

    normal, zoomed = results
    boxes = [normal.boxes.xyxy]
    zb = zoomed.boxes.xyxy.clone()
    zb[:, [0, 2]] -= (w * factor - w) // 2  # back into the original frame's pixels
    zb[:, [1, 3]] -= (h * factor - h) // 2
    zb[:, [0, 2]] = zb[:, [0, 2]].clamp(0, w)
    zb[:, [1, 3]] = zb[:, [1, 3]].clamp(0, h)
    boxes.append(zb)
    xyxy = torch.cat(boxes)
    conf = torch.cat([normal.boxes.conf, zoomed.boxes.conf])
    cls = torch.cat([normal.boxes.cls, zoomed.boxes.cls])
    keep = batched_nms(xyxy, conf, cls.long(), iou)
    return xyxy[keep].tolist(), conf[keep].tolist(), cls[keep].tolist()


@app.post("/api/detect")
async def detect(request: Request, conf: float = 0.25, imgsz: int = 640, zoomout: bool = True):
    """zoomout: also run the model on a zoomed-out copy of the frame. The training photos are
    site footage where people are small; a close-up (e.g. a webcam) scored ~0.3 normally and
    ~0.45-0.65 when zoomed out, so both passes run and the best boxes are kept."""
    data = await request.body()
    if not data:
        raise HTTPException(400, "empty body; send image bytes")
    try:
        img = Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(400, f"not an image: {exc}") from exc

    arr = np.ascontiguousarray(np.asarray(img)[:, :, ::-1])  # RGB -> BGR for ultralytics
    h, w = arr.shape[:2]
    t0 = time.perf_counter()
    with _model_lock:
        model = get_model()
        if zoomout:
            # Two separate calls: batching them letterboxes the normal frame differently and
            # lowered its scores.
            results = [
                model.predict(a, conf=conf, imgsz=imgsz, verbose=False)[0]
                for a in (arr, _padded(arr, PAD_FACTOR))
            ]
            xyxy, confs, classes = _merge(results, w, h, PAD_FACTOR)
        else:
            r = model.predict(arr, conf=conf, imgsz=imgsz, verbose=False)[0]
            xyxy, confs, classes = r.boxes.xyxy.tolist(), r.boxes.conf.tolist(), r.boxes.cls.tolist()
    ms = (time.perf_counter() - t0) * 1000

    dets = []
    for (x1, y1, x2, y2), c, k in zip(xyxy, confs, classes):
        if x2 - x1 < 1 or y2 - y1 < 1:
            continue
        cls = int(k)
        dets.append(
            {
                "cls": cls,
                "label": model.names[cls],
                "confidence": round(float(c), 4),
                "x1": x1 / w,
                "y1": y1 / h,
                "x2": x2 / w,
                "y2": y2 / h,
            }
        )
    return {"width": w, "height": h, "inferenceMs": round(ms, 1), "detections": dets}


@app.get("/api/training/status")
def training_status():
    return ts.status_summary()


@app.post("/api/training/pause")
def training_pause():
    return ts.request_pause()


@app.post("/api/training/resume")
def training_resume():
    return ts.start_training_process()


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("PORT", "8000")))
