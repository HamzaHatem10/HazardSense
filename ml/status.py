"""Show fine-tuning progress and time left.   python status.py [--watch]"""
import argparse
import time

import training_state as ts

LABELS = {
    "not_started": "Not started",
    "starting": "Starting...",
    "training": "Training",
    "pausing": "Pausing (finishing current epoch)",
    "paused": "Paused",
    "interrupted": "Stopped unexpectedly (resumable)",
    "finished": "Finished",
    "error": "Error",
}


def show() -> None:
    s = ts.status_summary()
    state = s.get("state", "not_started")
    print(f"State:        {LABELS.get(state, state)}")
    if s.get("epochs"):
        pct = ((s.get("epoch", 1) - 1) + (s.get("batch", 0) / max(1, s.get("batches", 1)))) / s["epochs"] * 100
        print(f"Epoch:        {s.get('epoch')}/{s['epochs']}   batch {s.get('batch', 0)}/{s.get('batches', 0)}   ({pct:.1f}% done)")
    if s.get("etaText") and state in ("training", "pausing"):
        print(f"Time left:    {s['etaText']}   (finishes around {s['finishAt']})")
    elif s.get("etaText") and state in ("paused", "interrupted"):
        print(f"Time left:    {s['etaText']} of training once resumed")
    if s.get("trainText"):
        print(f"Trained for:  {s['trainText']}")
    m = s.get("metrics") or {}
    if m.get("map50") is not None:
        print(f"Last val:     mAP50 {m['map50']:.3f}   mAP50-95 {m['map5095']:.3f}   "
              f"P {m['precision']:.3f}   R {m['recall']:.3f}")
    if s.get("bestMap50") is not None:
        print(f"Best mAP50:   {s['bestMap50']:.3f}")
    if s.get("baselineMap50") is not None:
        print(f"Start model:  mAP50 {s['baselineMap50']:.3f}  (the app switches to the new model only if it beats this)")
    if s.get("message"):
        print(f"Message:      {s['message']}")
    if state in ("paused", "interrupted"):
        print("\nResume with:  resume.cmd   (or the Resume button in the web app's Settings page)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--watch", action="store_true", help="refresh every 10 seconds")
    a = ap.parse_args()
    if not a.watch:
        show()
    else:
        import os

        try:
            while True:
                os.system("cls" if os.name == "nt" else "clear")
                show()
                state = ts.status_summary().get("state")
                if state in ("finished", "error", "paused", "interrupted", "not_started"):
                    break  # nothing more will change until training (re)starts
                print(f"\nUpdates every 10 seconds (last: {time.strftime('%H:%M:%S')}). "
                      "Close this window any time: training keeps running.")
                time.sleep(10)
        except KeyboardInterrupt:
            pass
