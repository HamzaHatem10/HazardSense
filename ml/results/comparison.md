# SafetyVision v2: original vs fine-tuned (rounds 1 to 3)

Evaluated 2026-12-12 18:39 on the held-out test split (640 px). Round 1 fine-tuned for 30 epochs on the merged Kaggle datasets (shlokraval/ppe-dataset-yolov8 + aiotthien/personal-protection-equipment-datasets). Round 2 continued for 12 more epochs after adding Ultralytics Construction-PPE (CC BY 4.0), with vest / vest-missing images repeated 3x. Round 3 continued for 12 more epochs after adding two face-mask datasets (techzizou, andrewmvd; CC0) and the ndomalau PPE dataset (CC BY 4.0), with mask-missing images repeated 2x; new images that were near-copies of existing test, val or train images were left out.

## Whole test split (both datasets) (4306 images)

| Metric | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| mAP@0.5 | 0.590 | 0.796 | 0.796 | 0.784 | -0.012 |
| mAP@0.5:0.95 | 0.345 | 0.525 | 0.525 | 0.513 | -0.012 |
| Precision | 0.552 | 0.708 | 0.715 | 0.706 | -0.009 |
| Recall | 0.635 | 0.848 | 0.863 | 0.839 | -0.024 |
| Inference (ms/image) | 5.0 | 5.0 | 4.9 | 5.0 | |

| Class (AP@0.5) | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| Fall-Detected | 0.978 | 0.976 | 0.975 | 0.973 | -0.002 |
| Gloves | 0.789 | 0.881 | 0.887 | 0.877 | -0.010 |
| Goggles | 0.631 | 0.936 | 0.936 | 0.931 | -0.005 |
| Hardhat | 0.729 | 0.935 | 0.938 | 0.937 | -0.001 |
| Mask | 0.472 | 0.577 | 0.560 | 0.561 | +0.001 |
| NO-Gloves | 0.814 | 0.931 | 0.927 | 0.927 | -0.000 |
| NO-Goggles | 0.703 | 0.955 | 0.953 | 0.952 | -0.001 |
| NO-Hardhat | 0.413 | 0.833 | 0.838 | 0.816 | -0.022 |
| NO-Mask | 0.551 | 0.622 | 0.622 | 0.578 | -0.044 |
| NO-Safety Vest | 0.086 | 0.367 | 0.376 | 0.345 | -0.031 |
| Person | 0.320 | 0.834 | 0.830 | 0.808 | -0.022 |
| Safety Vest | 0.589 | 0.711 | 0.710 | 0.704 | -0.006 |

## aiotthien dataset only (new source) (185 images)

| Metric | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| mAP@0.5 | 0.397 | 0.490 | 0.519 | 0.565 | +0.046 |
| mAP@0.5:0.95 | 0.209 | 0.282 | 0.309 | 0.338 | +0.028 |
| Precision | 0.454 | 0.579 | 0.648 | 0.619 | -0.029 |
| Recall | 0.431 | 0.509 | 0.516 | 0.539 | +0.024 |
| Inference (ms/image) | 5.0 | 5.0 | 4.9 | 4.9 | |

| Class (AP@0.5) | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| Gloves | 0.223 | 0.346 | 0.425 | 0.406 | -0.019 |
| Goggles | 0.215 | 0.354 | 0.380 | 0.356 | -0.024 |
| Hardhat | 0.339 | 0.241 | 0.354 | 0.667 | +0.312 |
| Mask | 0.092 | 0.219 | 0.266 | 0.214 | -0.052 |
| NO-Hardhat | 0.686 | 0.860 | 0.856 | 0.847 | -0.009 |
| Person | 0.621 | 0.809 | 0.800 | 0.865 | +0.066 |
| Safety Vest | 0.604 | 0.604 | 0.554 | 0.604 | +0.050 |

## Construction-PPE only (new source, has vest-missing labels) (200 images)

| Metric | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| mAP@0.5 | 0.400 | 0.476 | 0.727 | 0.732 | +0.005 |
| mAP@0.5:0.95 | 0.193 | 0.267 | 0.486 | 0.503 | +0.017 |
| Precision | 0.707 | 0.778 | 0.847 | 0.830 | -0.017 |
| Recall | 0.345 | 0.403 | 0.677 | 0.683 | +0.006 |
| Inference (ms/image) | 4.4 | 3.6 | 3.6 | 3.6 | |

| Class (AP@0.5) | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| Gloves | 0.115 | 0.300 | 0.793 | 0.798 | +0.005 |
| Goggles | 0.802 | 0.659 | 0.954 | 0.960 | +0.007 |
| Hardhat | 0.624 | 0.705 | 0.844 | 0.854 | +0.010 |
| NO-Gloves | 0.199 | 0.162 | 0.635 | 0.652 | +0.017 |
| NO-Goggles | 0.037 | 0.025 | 0.214 | 0.194 | -0.021 |
| NO-Hardhat | 0.181 | 0.477 | 0.589 | 0.592 | +0.003 |
| NO-Safety Vest | 0.578 | 0.547 | 0.691 | 0.703 | +0.011 |
| Person | 0.185 | 0.520 | 0.896 | 0.906 | +0.011 |
| Safety Vest | 0.876 | 0.887 | 0.932 | 0.934 | +0.002 |

## ndomalau PPE only (new source, helmet and vest labels) (307 images)

| Metric | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| mAP@0.5 | 0.527 | 0.588 | 0.580 | 0.807 | +0.228 |
| mAP@0.5:0.95 | 0.277 | 0.302 | 0.304 | 0.491 | +0.187 |
| Precision | 0.733 | 0.694 | 0.675 | 0.830 | +0.155 |
| Recall | 0.436 | 0.538 | 0.540 | 0.749 | +0.209 |
| Inference (ms/image) | 5.1 | 4.9 | 5.2 | 4.9 | |

| Class (AP@0.5) | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| Hardhat | 0.647 | 0.693 | 0.697 | 0.811 | +0.113 |
| NO-Hardhat | 0.362 | 0.501 | 0.489 | 0.748 | +0.259 |
| NO-Safety Vest | 0.468 | 0.638 | 0.648 | 0.777 | +0.129 |
| Person | 0.334 | 0.270 | 0.240 | 0.848 | +0.608 |
| Safety Vest | 0.825 | 0.837 | 0.824 | 0.853 | +0.029 |

## Face-mask datasets only (new source, mask labels only) (174 images)

| Metric | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| mAP@0.5 | 0.330 | 0.392 | 0.385 | 0.913 | +0.529 |
| mAP@0.5:0.95 | 0.133 | 0.157 | 0.164 | 0.605 | +0.441 |
| Precision | 0.406 | 0.464 | 0.446 | 0.884 | +0.438 |
| Recall | 0.403 | 0.512 | 0.495 | 0.888 | +0.393 |
| Inference (ms/image) | 4.1 | 3.9 | 4.0 | 3.9 | |

| Class (AP@0.5) | Original SafetyVision v2 | Fine-tuned round 1 | Fine-tuned round 2 | Fine-tuned round 3 | Change |
|---|---|---|---|---|---|
| Mask | 0.316 | 0.425 | 0.431 | 0.939 | +0.508 |
| NO-Mask | 0.344 | 0.360 | 0.338 | 0.888 | +0.550 |

## Caveats

- Most test images come from the Roboflow *PPE Combined* dataset, an earlier version of which SafetyVision v2 was itself trained on, and they share a source with the fine-tuning data. Scores on the whole test split are therefore in-domain and likely higher than on real site footage.
- The aiotthien-only table is the fairer out-of-source check, but it is small and only labels some classes (no fall, gloves-missing, goggles-missing, mask-missing or vest-missing labels).
- `No_Harness` has no examples in either dataset, so it is not evaluated.
- Construction-PPE's 200 validation images were kept out of training and used only as the Construction-PPE test view. Some of its images are AI-generated (per its README), and it has no mask, fall or harness labels.
- The ndomalau and face-mask test views are held-out parts of datasets that round 3 trained on (the other parts), so they favour round 3 over earlier models. The mask datasets only label faces, not workers, helmets or vests.
