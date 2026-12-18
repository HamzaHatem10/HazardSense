import { describe, expect, it } from 'vitest';
import { findZoneIntrusions, pointInPolygon, zonesApply } from '../ai/zoneCheck';
import { DetectionBox, SafetyZone } from '../types';
import { INITIAL_ZONES } from '../data/initialData';

const box = (over: Partial<DetectionBox>): DetectionBox => ({
  id: 'b',
  label: 'Worker',
  labelAr: 'عامل',
  confidence: 40,
  status: 'compliant',
  kind: 'person',
  modelClass: 'Person',
  topPct: 0,
  startPct: 0,
  leftPct: 0,
  widthPct: 10,
  heightPct: 10,
  ...over,
});

const square: SafetyZone = {
  id: 'Z',
  name: 'Zone',
  nameAr: 'منطقة',
  active: true,
  color: '#f00',
  points: [
    { x: 100, y: 100 },
    { x: 500, y: 100 },
    { x: 500, y: 500 },
    { x: 100, y: 500 },
  ],
};

describe('zone intrusion', () => {
  it('point in polygon', () => {
    expect(pointInPolygon({ x: 300, y: 300 }, square.points)).toBe(true);
    expect(pointInPolygon({ x: 50, y: 300 }, square.points)).toBe(false);
  });

  it("uses the worker's feet (bottom-centre of the box)", () => {
    // Box from 10%..20% across, 5%..60% down -> feet at x=150, y=337 (inside)
    const inside = box({ leftPct: 10, startPct: 10, topPct: 5, heightPct: 55 });
    // Head is inside but feet at y = 95% * 562 = 534 (below the zone)
    const feetOutside = box({ id: 'c', leftPct: 20, startPct: 20, topPct: 30, heightPct: 65 });
    const hits = findZoneIntrusions([inside, feetOutside], [square]);
    expect(hits.map((h) => h.box.id)).toEqual(['b']);
  });

  it('ignores inactive zones, demo boxes and low-confidence boxes', () => {
    const b = box({ leftPct: 25, startPct: 25, topPct: 20, heightPct: 30 });
    expect(findZoneIntrusions([b], [{ ...square, active: false }])).toHaveLength(0);
    expect(findZoneIntrusions([{ ...b, modelClass: undefined }], [square])).toHaveLength(0);
    expect(findZoneIntrusions([b], [square], 50)).toHaveLength(0);
  });

  it('counts a vest with no person box, but not a vest inside a person box twice', () => {
    const vest = box({ id: 'v', kind: 'ppe', modelClass: 'Safety Vest', leftPct: 28, startPct: 28, topPct: 30, heightPct: 10, widthPct: 4 });
    expect(findZoneIntrusions([vest], [square]).map((h) => h.box.id)).toEqual(['v']);
    const person = box({ id: 'p', leftPct: 25, startPct: 25, topPct: 20, heightPct: 40, widthPct: 10 });
    expect(findZoneIntrusions([person, vest], [square]).map((h) => h.box.id)).toEqual(['p']);
  });

  it('the walking worker on the CCTV picture is inside Restricted Zone A', () => {
    // Model output on the CCTV picture: Vest 44% at x 0.68-0.72, y 0.48-0.62 of the frame.
    const vest = box({ kind: 'ppe', modelClass: 'Safety Vest', leftPct: 68, startPct: 68, widthPct: 4, topPct: 48, heightPct: 14 });
    // The worker with the clipboard (Helmet 52% at x 0.26-0.30) is not.
    const helmet = box({ id: 'h', kind: 'ppe', modelClass: 'Hardhat', leftPct: 26, startPct: 26, widthPct: 4, topPct: 43, heightPct: 7 });
    expect(findZoneIntrusions([vest, helmet], INITIAL_ZONES).map((h) => h.box.id)).toEqual(['b']);
  });

  it('zones only apply to the CCTV picture', () => {
    expect(zonesApply('live', null)).toBe(true);
    expect(zonesApply('upload', null)).toBe(true);
    expect(zonesApply('upload', 'blob:x')).toBe(false);
    expect(zonesApply('webcam', null)).toBe(false);
  });
});
