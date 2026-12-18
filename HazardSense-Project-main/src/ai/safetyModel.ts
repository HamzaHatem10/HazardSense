import { useSyncExternalStore } from 'react';
import { AiStatus, DetectionBox } from '../types';

/** Raw detection returned by the Python server (ml/server.py). Coordinates are 0..1 of the frame. */
export interface RawDetection {
  cls: number;
  label: string;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A detection plus the time it was last seen, for smoothing across video frames. */
export interface HeldDetection extends RawDetection {
  seenAt: number;
}

function iou(a: RawDetection, b: RawDetection): number {
  const iw = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const ih = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const inter = iw * ih;
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Stop boxes flickering on live video: the model sometimes misses an object for a frame or two,
 * so a box that disappears is kept for `holdMs` unless a new box of the same class replaced it.
 */
export function holdDetections(
  prev: HeldDetection[],
  next: RawDetection[],
  now: number,
  holdMs = 700
): HeldDetection[] {
  const fresh: HeldDetection[] = next.map((d) => ({ ...d, seenAt: now }));
  const kept = prev.filter(
    (p) =>
      now - p.seenAt < holdMs &&
      !fresh.some((f) => f.cls === p.cls && iou(f, p) > 0.3)
  );
  return [...fresh, ...kept];
}

export interface DetectResponse {
  width: number;
  height: number;
  inferenceMs: number;
  detections: RawDetection[];
}

type Kind = NonNullable<DetectionBox['kind']>;

/** SafetyVision YOLOv8 classes -> display text and how the portal treats them. */
export const MODEL_CLASSES: Record<string, { en: string; ar: string; kind: Kind }> = {
  'Fall-Detected': { en: 'Fall Detected', ar: 'سقوط', kind: 'violation' },
  Gloves: { en: 'Gloves', ar: 'قفازات', kind: 'ppe' },
  Goggles: { en: 'Goggles', ar: 'نظارات واقية', kind: 'ppe' },
  Hardhat: { en: 'Helmet', ar: 'خوذة', kind: 'ppe' },
  Mask: { en: 'Mask', ar: 'كمامة', kind: 'ppe' },
  'NO-Gloves': { en: 'No Gloves', ar: 'بدون قفازات', kind: 'violation' },
  'NO-Goggles': { en: 'No Goggles', ar: 'بدون نظارات', kind: 'violation' },
  'NO-Hardhat': { en: 'No Helmet', ar: 'بدون خوذة', kind: 'violation' },
  'NO-Mask': { en: 'No Mask', ar: 'بدون كمامة', kind: 'violation' },
  'NO-Safety Vest': { en: 'No Vest', ar: 'بدون سترة', kind: 'violation' },
  No_Harness: { en: 'No Harness', ar: 'بدون حزام أمان', kind: 'violation' },
  Person: { en: 'Worker', ar: 'عامل', kind: 'person' },
  'Safety Vest': { en: 'Vest', ar: 'سترة', kind: 'ppe' },
};

/** Model classes that raise portal alerts, keyed to the alert category and rule they belong to. */
export const ALERT_CLASSES: Record<
  string,
  { category: 'No Helmet' | 'No Vest' | 'Fall'; ruleKey: 'helmet' | 'vest' | 'fall' }
> = {
  'NO-Hardhat': { category: 'No Helmet', ruleKey: 'helmet' },
  'NO-Safety Vest': { category: 'No Vest', ruleKey: 'vest' },
  'Fall-Detected': { category: 'Fall', ruleKey: 'fall' },
};

/**
 * Default "show boxes above this confidence" for the camera views, in percent.
 * YOLO scores are not percentages of certainty: correct detections on real footage often score
 * 0.3-0.6 (the model's own default cut-off is 0.25), so the old 75% demo value hid nearly everything.
 */
export const DEFAULT_VIEW_THRESHOLD = 25;

const API = '/api';

export async function detectImage(image: Blob, signal?: AbortSignal): Promise<DetectResponse> {
  const res = await fetch(`${API}/detect?conf=0.25`, {
    method: 'POST',
    body: image,
    headers: { 'Content-Type': image.type || 'image/jpeg' },
    signal,
  });
  if (!res.ok) throw new Error(`detect failed: ${res.status}`);
  return res.json();
}

export async function fetchAiHealth(): Promise<AiStatus> {
  try {
    const res = await fetch(`${API}/health`);
    if (!res.ok) return { online: false };
    const h = await res.json();
    return { online: true, weights: h.weights, device: h.device };
  } catch {
    return { online: false };
  }
}

/**
 * Convert frame-normalized boxes into percentages of the container, accounting for
 * `object-fit: cover` cropping of the media element.
 */
export function toDetectionBoxes(
  dets: RawDetection[],
  media: { width: number; height: number },
  container: { width: number; height: number }
): DetectionBox[] {
  const { width: cw, height: ch } = container;
  const { width: vw, height: vh } = media;
  if (!cw || !ch || !vw || !vh) return [];
  const s = Math.max(cw / vw, ch / vh);
  const dw = vw * s;
  const dh = vh * s;
  const ox = (dw - cw) / 2;
  const oy = (dh - ch) / 2;
  const clamp = (v: number) => Math.min(100, Math.max(0, v));

  return dets.map((d, i) => {
    const info = MODEL_CLASSES[d.label] ?? { en: d.label, ar: d.label, kind: 'ppe' as Kind };
    const left = clamp(((d.x1 * dw - ox) / cw) * 100);
    const right = clamp(((d.x2 * dw - ox) / cw) * 100);
    const top = clamp(((d.y1 * dh - oy) / ch) * 100);
    const bottom = clamp(((d.y2 * dh - oy) / ch) * 100);
    return {
      id: `AI-${i}`,
      label: info.en,
      labelAr: info.ar,
      confidence: Math.round(d.confidence * 100),
      status: info.kind === 'violation' ? 'violation' : 'compliant',
      kind: info.kind,
      modelClass: d.label,
      topPct: top,
      startPct: left,
      leftPct: left,
      widthPct: right - left,
      heightPct: bottom - top,
    };
  });
}

// ------------------------------------------------------------------ shared live state
// The camera panel publishes what the model currently sees; App and the views read it.

interface LiveState {
  status: AiStatus;
  boxes: DetectionBox[] | null; // null = no AI result for the current feed yet
}

let liveState: LiveState = { status: { online: false }, boxes: null };
const listeners = new Set<() => void>();

export function publishLive(next: Partial<LiveState>) {
  liveState = {
    status: next.status ?? liveState.status,
    boxes: next.boxes !== undefined ? next.boxes : liveState.boxes,
  };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

let snapshotProvider: (() => string | null) | null = null;

/** The visible camera panel registers how to grab an annotated frame for alert snapshots. */
export function setLiveSnapshotProvider(fn: (() => string | null) | null) {
  snapshotProvider = fn;
}

export function getLiveSnapshot(): string | null {
  try {
    return snapshotProvider?.() ?? null;
  } catch {
    return null;
  }
}

export function useLiveAi(): LiveState {
  return useSyncExternalStore(subscribe, () => liveState);
}
