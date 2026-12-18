"""Merge the downloaded Kaggle datasets into one YOLO dataset in SafetyVision's 13-class format.

Usage:  .venv\\Scripts\\python prepare_dataset.py
Output: datasets/merged/{images,labels}/{train,val,test}, datasets/merged/data.yaml,
        datasets/merged/report.json (what was mapped, dropped, counted)

Each dataset's own class names are mapped onto the model's classes by name. Classes the
model doesn't have (shoes, ears, tools, ...) are dropped. Datasets that label heads and
helmets separately get "NO-Hardhat" boxes for heads with no helmet on them.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "datasets" / "raw"
OUT = ROOT / "datasets" / "merged"
BASE_WEIGHTS = ROOT / "weights" / "safetyvision_v2.pt"
# Folder / zip names under datasets/raw (SH17 left out). construction-ppe = Ultralytics
# Construction-PPE (CC BY 4.0), added in round 2 for more vest / no-vest examples.
# Round 3 added (all checked for copies of our test/val/train images, see DUPLICATES):
#   mask_techzizou  Kaggle techzizou/labeled-mask-dataset-yolo-darknet (CC0), flat YOLO folder
#   mask_andrewmvd  Kaggle andrewmvd/face-mask-detection (CC0), Pascal VOC xml
#   ppe_ndomalau    Kaggle ndomalau PPE dataset (CC BY 4.0), YOLO train/valid/test
DATASETS = ["ppe_yolov8", "ppe_aiot", "construction-ppe", "mask_techzizou", "mask_andrewmvd", "ppe_ndomalau"]
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
# Construction-PPE has no test split: its 200 val images become extra TEST images, so the new
# model is also scored on a source it never trained on. The older datasets' splits are unchanged,
# so the original test images stay exactly the same.
SPLIT_OVERRIDE = {"construction-ppe": {"val": "test"}}
# Datasets with no splits of their own: train/val/test percentages (by a hash of the file name,
# so the split never changes between runs). 10% test gives a small mask-only test view.
AUTO_SPLIT = {"mask_techzizou": (80, 10), "mask_andrewmvd": (80, 10)}
# Class names for datasets without a data.yaml.
NAMES = {"mask_techzizou": ["with mask", "without mask"]}
# Raw images (paths relative to datasets/raw) that are near-copies of images already in the merged
# test, val or train splits (perceptual hash, Hamming distance <= 6). Left out so the test scores
# stay honest and nothing is counted twice.
DUPLICATES = RAW / "round3_duplicates.json"
# Rare classes: training images containing them are repeated this many times in total
# (hard links, no extra disk space). Vest-missing had 2,022 boxes against 42,600 helmets.
OVERSAMPLE = {"NO-Safety Vest": 3, "NO-Mask": 2}
OVERSAMPLE_DATASET = {"construction-ppe": ({"Safety Vest", "NO-Safety Vest"}, 3)}

# normalized source name -> target model class.  "__head__" is handled specially.
ALIASES = {
    "hardhat": "Hardhat", "helmet": "Hardhat", "safetyhelmet": "Hardhat", "hardhats": "Hardhat",
    "withhelmet": "Hardhat", "hat": "Hardhat",
    "nohardhat": "NO-Hardhat", "nohelmet": "NO-Hardhat", "withouthelmet": "NO-Hardhat",
    "safetyvest": "Safety Vest", "vest": "Safety Vest", "reflectivevest": "Safety Vest",
    "withvest": "Safety Vest", "safetyjacket": "Safety Vest",
    "nosafetyvest": "NO-Safety Vest", "novest": "NO-Safety Vest", "withoutvest": "NO-Safety Vest",
    "gloves": "Gloves", "glove": "Gloves", "safetygloves": "Gloves",
    "nogloves": "NO-Gloves", "noglove": "NO-Gloves",
    "goggles": "Goggles", "glasses": "Goggles", "safetyglasses": "Goggles", "eyewear": "Goggles",
    "nogoggles": "NO-Goggles", "noglasses": "NO-Goggles", "nogoggle": "NO-Goggles",
    "mask": "Mask", "facemask": "Mask", "facemaskmedical": "Mask", "safetymask": "Mask", "withmask": "Mask",
    "nomask": "NO-Mask", "nofacemask": "NO-Mask", "withoutmask": "NO-Mask",
    # Mask worn below the nose: neither class fits, so images with one are left out entirely
    # (dropping just the box would teach the model that face is "nothing").
    "maskwearedincorrect": "__skip_image__",
    "person": "Person", "worker": "Person", "human": "Person", "people": "Person",
    "falldetected": "Fall-Detected", "fall": "Fall-Detected", "fallen": "Fall-Detected",
    "noharness": "No_Harness",
    "head": "__head__",
}


def norm(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower())


def model_classes() -> list[str]:
    from ultralytics import YOLO

    names = YOLO(str(BASE_WEIGHTS)).names
    return [names[i] for i in sorted(names)]


def extract(name: str) -> Path:
    folder = RAW / name
    zpath = RAW / f"{name}.zip"
    if folder.exists() and any(folder.iterdir()):
        return folder
    if not zpath.exists():
        raise SystemExit(f"Missing {zpath}. Download it first.")
    print(f"[{name}] extracting {zpath.name} ...")
    with zipfile.ZipFile(zpath) as z:
        z.extractall(folder)
    return folder


def find_splits(root: Path) -> tuple[list[tuple[str, Path, Path]], list[str] | None]:
    """Return [(split, images_dir, labels_dir)] and class names from data.yaml if present."""
    names = None
    yamls = sorted(root.rglob("data.yaml")) + sorted(root.rglob("*.yaml"))
    for y in yamls:
        try:
            cfg = yaml.safe_load(y.read_text(encoding="utf-8", errors="ignore"))
        except yaml.YAMLError:
            continue
        if isinstance(cfg, dict) and "names" in cfg:
            n = cfg["names"]
            names = [n[k] for k in sorted(n)] if isinstance(n, dict) else list(n)
            print(f"  classes from {y.relative_to(root)}: {names}")
            break

    splits = []
    for images_dir in sorted(p for p in root.rglob("images") if p.is_dir()):
        labels_dir = images_dir.parent / "labels"
        if not labels_dir.is_dir():
            continue
        tag = images_dir.parent.name.lower()
        split = {"train": "train", "valid": "val", "val": "val", "validation": "val", "test": "test"}.get(tag)
        # layout images/train + labels/train
        if split is None:
            for sub in sorted(p for p in images_dir.iterdir() if p.is_dir()):
                s = {"train": "train", "valid": "val", "val": "val", "validation": "val", "test": "test"}.get(sub.name.lower())
                if s and (labels_dir / sub.name).is_dir():
                    splits.append((s, sub, labels_dir / sub.name))
            if not splits:
                splits.append(("auto", images_dir, labels_dir))
        else:
            splits.append((split, images_dir, labels_dir))
    return splits, names


def auto_split(stem: str, train: int = 85, val: int = 10) -> str:
    h = int(hashlib.md5(stem.encode()).hexdigest(), 16) % 100
    return "train" if h < train else "val" if h < train + val else "test"


def read_yolo(lbl: Path) -> list[tuple[int, list[float]]]:
    """YOLO label file -> [(class index, [cx, cy, w, h])]; polygons become their bounding box."""
    out = []
    for line in lbl.read_text(encoding="utf-8", errors="ignore").splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        try:
            c = int(float(parts[0]))
            xywh = [float(v) for v in parts[1:5]]
            if len(parts) > 5:  # polygon (segmentation) -> bounding box
                pts = [float(v) for v in parts[1:]]
                xs, ys = pts[0::2], pts[1::2]
                xywh = [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)]
        except ValueError:
            continue
        out.append((c, xywh))
    return out


def read_voc(xml: Path, names: list[str]) -> list[tuple[int, list[float]]]:
    """Pascal VOC xml -> YOLO-style boxes; unknown class names are added to `names`."""
    import xml.etree.ElementTree as ET

    r = ET.parse(xml).getroot()
    W, H = float(r.findtext("size/width") or 0), float(r.findtext("size/height") or 0)
    out = []
    for o in r.iter("object"):
        n, b = o.findtext("name", "").strip(), o.find("bndbox")
        if b is None or not W or not H:
            continue
        if n not in names:
            names.append(n)
        x1, y1, x2, y2 = (float(b.findtext(k)) for k in ("xmin", "ymin", "xmax", "ymax"))
        x1, x2 = max(0.0, min(x1, x2)), min(W, max(x1, x2))
        y1, y2 = max(0.0, min(y1, y2)), min(H, max(y1, y2))
        if x2 - x1 < 1 or y2 - y1 < 1:
            continue
        out.append((names.index(n), [(x1 + x2) / 2 / W, (y1 + y2) / 2 / H, (x2 - x1) / W, (y2 - y1) / H]))
    return out


def iter_dataset(ds: str, root: Path):
    """Yield (split tag, image path, [(class index, xywh)]) for every labelled image, and fill
    in the dataset's class names (returned list is updated in place for VOC datasets)."""
    names: list[str] = list(NAMES.get(ds, []))
    voc = [p for p in root.rglob("annotations") if p.is_dir()]
    if voc:  # Pascal VOC: annotations/*.xml next to images/
        img_dir = voc[0].parent / "images"
        items = []
        for xml in sorted(voc[0].glob("*.xml")):
            img = next((img_dir / f"{xml.stem}{e}" for e in (".png", ".jpg", ".jpeg") if (img_dir / f"{xml.stem}{e}").exists()), None)
            if img:
                items.append(("auto", img, read_voc(xml, names)))
        return names, items
    if ds in NAMES:  # flat folder: image + same-name .txt side by side
        items = [("auto", img, read_yolo(img.with_suffix(".txt")))
                 for img in sorted(root.rglob("*")) if img.suffix.lower() in IMG_EXT and img.with_suffix(".txt").exists()]
        return names, items
    splits, yaml_names = find_splits(root)
    if not yaml_names:
        raise SystemExit(f"[{ds}] no data.yaml with class names found — inspect {root} manually.")
    items = []
    for split_tag, img_dir, lbl_dir in splits:
        for img in img_dir.rglob("*"):
            if img.suffix.lower() in IMG_EXT:
                lbl = lbl_dir / img.relative_to(img_dir).with_suffix(".txt")
                if lbl.exists():
                    items.append((split_tag, img, read_yolo(lbl)))
    return yaml_names, items


def overlap_ratio(a, b) -> float:
    """Fraction of box a (cx,cy,w,h) covered by box b."""
    ax1, ay1, ax2, ay2 = a[0] - a[2] / 2, a[1] - a[3] / 2, a[0] + a[2] / 2, a[1] + a[3] / 2
    bx1, by1, bx2, by2 = b[0] - b[2] / 2, b[1] - b[3] / 2, b[0] + b[2] / 2, b[1] + b[3] / 2
    iw = max(0.0, min(ax2, bx2) - max(ax1, bx1))
    ih = max(0.0, min(ay2, by2) - max(ay1, by1))
    area = max(1e-9, a[2] * a[3])
    return iw * ih / area


def link_or_copy(src: Path, dst: Path) -> None:
    if dst.exists():
        return
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def main() -> None:
    targets = model_classes()
    tid = {n: i for i, n in enumerate(targets)}
    print("Model classes:", targets)

    if OUT.exists():
        shutil.rmtree(OUT)
    for s in ("train", "val", "test"):
        (OUT / "images" / s).mkdir(parents=True)
        (OUT / "labels" / s).mkdir(parents=True)

    report: dict = {"modelClasses": targets, "datasets": {}}
    totals = Counter()

    try:
        duplicates = set(json.loads(DUPLICATES.read_text(encoding="utf-8")))
    except OSError:
        duplicates = set()

    for ds in DATASETS:
        root = extract(ds)
        print(f"[{ds}] scanning {root}")
        names, items = iter_dataset(ds, root)
        mapping = {i: ALIASES.get(norm(n)) for i, n in enumerate(names)}
        dropped = sorted({names[i] for i, t in mapping.items() if t is None})
        print(f"  mapping: { {names[i]: t for i, t in mapping.items()} }")
        has_helmet_cls = any(t == "Hardhat" for t in mapping.values())

        stats = {"images": Counter(), "boxes": Counter(), "dropped": dropped, "skippedEmpty": 0,
                 "skippedDuplicate": 0, "skippedIncorrectMask": 0,
                 "mapping": {names[i]: t for i, t in mapping.items()}}
        for split_tag, img, raw_boxes in items:
                if img.relative_to(RAW).as_posix() in duplicates:
                    stats["skippedDuplicate"] += 1
                    continue
                if any(mapping.get(c) == "__skip_image__" for c, _ in raw_boxes):
                    stats["skippedIncorrectMask"] += 1
                    continue
                boxes, heads = [], []
                for c, xywh in raw_boxes:
                    t = mapping.get(c)
                    if t == "__head__":
                        heads.append(xywh)
                    elif t:
                        boxes.append((tid[t], xywh))
                if has_helmet_cls:
                    helmets = [b for c, b in boxes if c == tid["Hardhat"]]
                    for h in heads:
                        if not any(overlap_ratio(hm, h) > 0.3 or overlap_ratio(h, hm) > 0.3 for hm in helmets):
                            boxes.append((tid["NO-Hardhat"], h))
                if not boxes:
                    stats["skippedEmpty"] += 1
                    continue
                split = auto_split(img.stem, *AUTO_SPLIT.get(ds, (85, 10))) if split_tag == "auto" else split_tag
                split = SPLIT_OVERRIDE.get(ds, {}).get(split, split)
                stem = f"{ds}_{hashlib.md5(str(img.relative_to(root)).encode()).hexdigest()[:10]}"
                label_text = "\n".join(f"{c} {x:.6f} {y:.6f} {w:.6f} {h:.6f}" for c, (x, y, w, h) in boxes) + "\n"
                copies = 1
                if split == "train":
                    present = {targets[c] for c, _ in boxes}
                    copies = max([1] + [n for cls, n in OVERSAMPLE.items() if cls in present])
                    ds_classes, ds_n = OVERSAMPLE_DATASET.get(ds, (set(), 1))
                    if present & ds_classes:
                        copies = max(copies, ds_n)
                for k in range(copies):
                    name = stem if k == 0 else f"{stem}_rep{k}"
                    link_or_copy(img, OUT / "images" / split / f"{name}{img.suffix.lower()}")
                    (OUT / "labels" / split / f"{name}.txt").write_text(label_text, encoding="utf-8")
                stats["images"][split] += 1
                stats.setdefault("repeatedCopies", 0)
                stats["repeatedCopies"] += copies - 1
                for c, _ in boxes:
                    stats["boxes"][targets[c]] += 1
                    totals[targets[c]] += 1
        print(f"  images per split: {dict(stats['images'])}; dropped classes: {dropped}; "
              f"duplicates skipped: {stats['skippedDuplicate']}; incorrect-mask images skipped: {stats['skippedIncorrectMask']}")
        report["datasets"][ds] = stats

    # Training needs a validation set: carve one out of train if no dataset provided it.
    if not any((OUT / "images" / "val").iterdir()):
        print("No validation split found; moving ~10% of train to val.")
        for img in list((OUT / "images" / "train").iterdir()):
            if int(hashlib.md5(img.stem.encode()).hexdigest(), 16) % 10 == 0:
                img.rename(OUT / "images" / "val" / img.name)
                lbl = OUT / "labels" / "train" / f"{img.stem}.txt"
                lbl.rename(OUT / "labels" / "val" / lbl.name)

    data = {
        "path": str(OUT),
        "train": "images/train",
        "val": "images/val",
        "test": "images/test",
        "names": {i: n for i, n in enumerate(targets)},
    }
    (OUT / "data.yaml").write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
    report["boxesPerClass"] = dict(totals)
    report["imagesPerSplit"] = {s: len(list((OUT / "images" / s).iterdir())) for s in ("train", "val", "test")}
    (OUT / "report.json").write_text(json.dumps(report, indent=2, default=dict), encoding="utf-8")
    print("\nBoxes per class:", dict(totals))
    print("Images per split:", report["imagesPerSplit"])
    print(f"Wrote {OUT / 'data.yaml'}")


if __name__ == "__main__":
    main()
