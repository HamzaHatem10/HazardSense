import { describe, expect, it } from 'vitest';
import { holdDetections, RawDetection } from '../ai/safetyModel';

const det = (cls: number, x1: number, confidence = 0.4): RawDetection => ({
  cls,
  label: String(cls),
  confidence,
  x1,
  y1: 0.1,
  x2: x1 + 0.2,
  y2: 0.5,
});

describe('holdDetections', () => {
  it('keeps a box the model missed for one frame', () => {
    const first = holdDetections([], [det(11, 0.3)], 0);
    const second = holdDetections(first, [], 120);
    expect(second).toHaveLength(1);
  });

  it('drops a box once it has been missing longer than the hold time', () => {
    const first = holdDetections([], [det(11, 0.3)], 0);
    expect(holdDetections(first, [], 800)).toHaveLength(0);
  });

  it('replaces an old box with the new one of the same class instead of doubling it', () => {
    const first = holdDetections([], [det(11, 0.3, 0.4)], 0);
    const second = holdDetections(first, [det(11, 0.32, 0.6)], 120);
    expect(second).toHaveLength(1);
    expect(second[0].confidence).toBe(0.6);
  });

  it('keeps boxes of different classes in the same place', () => {
    const first = holdDetections([], [det(7, 0.3)], 0); // NO-Hardhat
    const second = holdDetections(first, [det(8, 0.3)], 120); // NO-Mask
    expect(second.map((d) => d.cls).sort()).toEqual([7, 8]);
  });
});
