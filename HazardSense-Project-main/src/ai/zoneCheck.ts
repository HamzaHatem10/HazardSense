import { DetectionBox, SafetyZone, VideoSourceMode, ZonePoint } from '../types';

/**
 * Restricted-zone intrusion check for real AI detections.
 *
 * Zones are drawn in Zones & Rules on the fixed CCTV picture, in a 1000 x 562 coordinate space
 * that is stretched over the whole video panel (the overlay SVG uses preserveAspectRatio="none").
 * Detection boxes are percentages of that same panel, so a box's position converts directly.
 */
export const ZONE_SPACE = { width: 1000, height: 562 };

/** Zones belong to the CCTV picture, so they only apply while that picture is on screen. */
export function zonesApply(sourceMode: VideoSourceMode, uploadedVideoUrl: string | null): boolean {
  return sourceMode === 'live' || (sourceMode === 'upload' && !uploadedVideoUrl);
}

/** Ray-casting point-in-polygon test. */
export function pointInPolygon(p: ZonePoint, poly: ZonePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Where a detected worker stands, in zone coordinates: the bottom-centre of the box.
 * For a Person box that is the feet. A helmet / vest box with no Person box around it still means
 * a worker is there (the model often finds the PPE but not the whole person on distant workers);
 * its bottom-centre is the best available guess.
 */
function standingPoint(box: DetectionBox): ZonePoint {
  const left = box.leftPct ?? box.startPct;
  return {
    x: ((left + box.widthPct / 2) / 100) * ZONE_SPACE.width,
    y: ((box.topPct + box.heightPct) / 100) * ZONE_SPACE.height,
  };
}

function contains(outer: DetectionBox, inner: DetectionBox): boolean {
  const ol = outer.leftPct ?? outer.startPct;
  const il = inner.leftPct ?? inner.startPct;
  const cx = il + inner.widthPct / 2;
  const cy = inner.topPct + inner.heightPct / 2;
  return cx >= ol && cx <= ol + outer.widthPct && cy >= outer.topPct && cy <= outer.topPct + outer.heightPct;
}

export interface ZoneIntrusion {
  zone: SafetyZone;
  box: DetectionBox;
}

/**
 * Real AI boxes (demo boxes have no modelClass) whose worker stands inside an active zone.
 * Returns one entry per intruding worker box, highest confidence first.
 */
export function findZoneIntrusions(
  boxes: DetectionBox[],
  zones: SafetyZone[],
  minConfidence = 0
): ZoneIntrusion[] {
  const active = zones.filter((z) => z.active && z.points.length >= 3);
  if (!active.length) return [];
  const ai = boxes.filter((b) => b.modelClass && b.confidence >= minConfidence);
  const people = ai.filter((b) => b.kind === 'person');
  // Worker evidence: Person boxes, plus PPE / violation boxes not already inside a Person box.
  const workers = [...people, ...ai.filter((b) => b.kind !== 'person' && !people.some((p) => contains(p, b)))];

  const hits: ZoneIntrusion[] = [];
  for (const box of workers) {
    const at = standingPoint(box);
    const zone = active.find((z) => pointInPolygon(at, z.points));
    if (zone) hits.push({ zone, box });
  }
  return hits.sort((a, b) => b.box.confidence - a.box.confidence);
}
