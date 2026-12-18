"""Compare the original SafetyVision v2 model with the fine-tuned model on the held-out TEST split.

Usage:
    .venv\\Scripts\\python compare.py          run now (training must be finished)
    .venv\\Scripts\\python compare.py --wait   wait for training to finish, then run

Writes results/comparison.md (tables for the report), results/comparison.json and
results/comparison.html (the same results as an easy-to-read page with charts; see report.py).
Neither model trained on these test images. Evaluated twice:
  * the whole test split (4,306 images, both datasets)
  * only the aiotthien dataset's test images: a different source that neither the original
    model's training data nor (for these images) the fine-tune ever saw
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import training_state as ts

ROOT = ts.ROOT
MERGED = ROOT / "datasets" / "merged"
RESULTS = ROOT / "results"
CPPE_PREFIX = "construction-ppe_"
MASK_PREFIX = ("mask_techzizou_", "mask_andrewmvd_")
NDOMALAU_PREFIX = "ppe_ndomalau_"
# Test images added after round 1 (new-source views). "all" leaves them out so it keeps exactly
# the original 4,306 test images and stays comparable across rounds.
NEW_SOURCES = (CPPE_PREFIX, *MASK_PREFIX, NDOMALAU_PREFIX)
if ts.RUN_NAME == ts.FIRST_RUN:
    TARGETS = {
        "Original SafetyVision v2": ts.BASE_WEIGHTS,
        "Fine-tuned (HazardSense)": ts.BEST_WEIGHTS,
    }
else:  # later rounds: the original plus every round so far, so each round's effect is visible
    last = ts.ROUNDS.index(ts.RUN_NAME) if ts.RUN_NAME in ts.ROUNDS else 1
    TARGETS = {"Original SafetyVision v2": ts.BASE_WEIGHTS}
    for k in range(last + 1):
        TARGETS[f"Fine-tuned round {k + 1}"] = ts.BEST_WEIGHTS if k == last else ts.round_best(ts.ROUNDS[k])


def wait_for_training() -> None:
    print("[compare] waiting for training to finish ...", flush=True)
    give_up = time.time() + 7 * 86400
    while time.time() < give_up:
        if ts.read_status().get("state") == "finished" and ts.training_pid() is None:
            print("[compare] training finished; starting evaluation", flush=True)
            time.sleep(30)  # let the GPU / files settle
            return
        time.sleep(60)
    sys.exit("[compare] gave up after 7 days")


def subset_yaml(name: str, prefix: str | tuple | None, exclude: str | tuple | None = None) -> tuple[Path, int]:
    """data yaml whose 'val' is the test split (optionally only / not files from one dataset)."""
    import yaml

    imgs = sorted((MERGED / "images" / "test").iterdir())
    if prefix:
        imgs = [p for p in imgs if p.name.startswith(prefix)]
    if exclude:
        imgs = [p for p in imgs if not p.name.startswith(exclude)]
    lst = MERGED / f"test_{name}.txt"
    lst.write_text("\n".join(str(p) for p in imgs), encoding="utf-8")
    cfg = yaml.safe_load((MERGED / "data.yaml").read_text(encoding="utf-8"))
    cfg["val"] = str(lst)
    cfg.pop("test", None)
    out = MERGED / f"test_{name}.yaml"
    out.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return out, len(imgs)


def evaluate(weights: Path, data: Path) -> dict:
    from ultralytics import YOLO

    model = YOLO(str(weights))
    r = model.val(data=str(data), imgsz=640, batch=16, workers=0, plots=False, verbose=False)
    per_class = {model.names[int(c)]: float(r.box.ap50[i]) for i, c in enumerate(r.box.ap_class_index)}
    return {
        "mAP50": float(r.box.map50),
        "mAP50_95": float(r.box.map),
        "precision": float(r.box.mp),
        "recall": float(r.box.mr),
        "ms_per_image": float(r.speed.get("inference", 0.0)),
        "per_class_ap50": per_class,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wait", action="store_true")
    args = ap.parse_args()
    if args.wait:
        wait_for_training()
    for name, w in TARGETS.items():
        if not w.exists():
            sys.exit(f"missing {name} weights: {w}")

    RESULTS.mkdir(exist_ok=True)
    status = ts.read_status()
    # "all" keeps exactly the original 4,306 test images so scores stay comparable across rounds.
    splits = {
        "all": ("Whole test split (both datasets)", *subset_yaml("all", None, exclude=NEW_SOURCES)),
        "aiot": ("aiotthien dataset only (new source)", *subset_yaml("aiot", "ppe_aiot_")),
    }
    test_names = [p.name for p in (MERGED / "images" / "test").iterdir()]
    for key, title, prefix in (
        ("cppe", "Construction-PPE only (new source, has vest-missing labels)", CPPE_PREFIX),
        ("ndomalau", "ndomalau PPE only (new source, helmet and vest labels)", NDOMALAU_PREFIX),
        ("masks", "Face-mask datasets only (new source, mask labels only)", MASK_PREFIX),
    ):
        if any(n.startswith(prefix) for n in test_names):
            splits[key] = (title, *subset_yaml(key, prefix))
    results: dict = {
        "trainedEpochs": status.get("epochs") or len(status.get("epochTimes", [])),
        "evaluated": time.strftime("%Y-%m-%d %H:%M"),
        "splits": {},
    }
    for key, (title, yaml_path, n) in splits.items():
        results["splits"][key] = {"title": title, "images": n, "models": {}}
        for name, w in TARGETS.items():
            print(f"[compare] {title}: {name} ...", flush=True)
            results["splits"][key]["models"][name] = evaluate(w, yaml_path)

    (RESULTS / "comparison.json").write_text(json.dumps(results, indent=2), encoding="utf-8")

    # ---- markdown report
    names = list(TARGETS)
    rounds = len(names) - 1
    round2 = rounds >= 2
    kaggle = ("the merged Kaggle datasets (shlokraval/ppe-dataset-yolov8 + "
              "aiotthien/personal-protection-equipment-datasets)")

    def epochs(run: str) -> str:
        try:
            return str(json.loads((ts.RUNS_DIR / run / "status.json").read_text(encoding="utf-8")).get("epochs", "?"))
        except (OSError, ValueError):
            return "?"

    added = [
        f"Round 1 fine-tuned for {epochs(ts.ROUNDS[0])} epochs on {kaggle}.",
        f"Round 2 continued for {epochs(ts.ROUNDS[1])} more epochs after adding Ultralytics Construction-PPE "
        "(CC BY 4.0), with vest / vest-missing images repeated 3x.",
        f"Round 3 continued for {epochs(ts.ROUNDS[2])} more epochs after adding two face-mask datasets "
        "(techzizou, andrewmvd; CC0) and the ndomalau PPE dataset (CC BY 4.0), with mask-missing images "
        "repeated 2x; new images that were near-copies of existing test, val or train images were left out.",
    ]
    trained = " ".join(added[:rounds]) if round2 else f"Fine-tuned for {results['trainedEpochs']} epochs on {kaggle}."
    lines = [
        "# SafetyVision v2: original vs fine-tuned" + (f" (rounds 1 to {rounds})" if round2 else ""),
        "",
        f"Evaluated {time.strftime('%Y-%m-%d %H:%M')} on the held-out test split (640 px). {trained}",
        "",
    ]
    # "Change" = last model minus the one before it (round 2 vs round 1, or fine-tuned vs original).
    head = " | ".join(names)
    sep = "|---" * (len(names) + 2) + "|"
    for key, split in results["splits"].items():
        ms = [split["models"][n] for n in names]
        lines += [f"## {split['title']} ({split['images']} images)", "",
                  f"| Metric | {head} | Change |", sep]
        for label, k in (("mAP@0.5", "mAP50"), ("mAP@0.5:0.95", "mAP50_95"),
                         ("Precision", "precision"), ("Recall", "recall")):
            vals = " | ".join(f"{m[k]:.3f}" for m in ms)
            lines.append(f"| {label} | {vals} | {ms[-1][k] - ms[-2][k]:+.3f} |")
        vals = " | ".join(f"{m['ms_per_image']:.1f}" for m in ms)
        lines.append(f"| Inference (ms/image) | {vals} | |")
        lines += ["", f"| Class (AP@0.5) | {head} | Change |", sep]
        for cls in sorted(set().union(*(m["per_class_ap50"] for m in ms))):
            v = [m["per_class_ap50"].get(cls) for m in ms]
            if any(x is None for x in v):
                continue
            lines.append(f"| {cls} | " + " | ".join(f"{x:.3f}" for x in v) + f" | {v[-1] - v[-2]:+.3f} |")
        lines.append("")
    lines += [
        "## Caveats",
        "",
        "- Most test images come from the Roboflow *PPE Combined* dataset, an earlier version of which "
        "SafetyVision v2 was itself trained on, and they share a source with the fine-tuning data. "
        "Scores on the whole test split are therefore in-domain and likely higher than on real site footage.",
        "- The aiotthien-only table is the fairer out-of-source check, but it is small and only labels "
        "some classes (no fall, gloves-missing, goggles-missing, mask-missing or vest-missing labels).",
        "- `No_Harness` has no examples in either dataset, so it is not evaluated.",
    ]
    if round2:
        lines.append("- Construction-PPE's 200 validation images were kept out of training and used only as "
                     "the Construction-PPE test view. Some of its images are AI-generated (per its README), "
                     "and it has no mask, fall or harness labels.")
    if rounds >= 3:
        lines.append("- The ndomalau and face-mask test views are held-out parts of datasets that round 3 trained "
                     "on (the other parts), so they favour round 3 over earlier models. The mask datasets only "
                     "label faces, not workers, helmets or vests.")
    (RESULTS / "comparison.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    print(f"\n[compare] wrote {RESULTS / 'comparison.md'}", flush=True)
    import report

    print(f"[compare] wrote {report.build()}  (open it in a browser)", flush=True)


if __name__ == "__main__":
    main()
