import { describe, expect, it } from 'vitest';
import { fatArrow } from '../src/geo';
import { activePhaseIndex, movementPathAt, zoneRingAt, type SceneMovement, type SceneZone } from '../src/scene';

const move: SceneMovement = {
  id: 'm',
  side: 'a',
  kind: 'attack',
  label: { zh: '甲', en: 'A' },
  path: [
    { lon: 117.0, lat: 34.0, t: 0 },
    { lon: 117.2, lat: 34.0, t: 100 },
    { lon: 117.2, lat: 34.2, t: 200 },
  ],
  start: 0,
  end: 200,
  widthKm: 2,
};

describe('movements', () => {
  it('reveals the path progressively', () => {
    expect(movementPathAt(move, -1)).toBeNull();
    const half = movementPathAt(move, 50)!;
    expect(half).toHaveLength(2);
    expect(half[1]![0]).toBeCloseTo(117.1);
    expect(movementPathAt(move, 500)).toHaveLength(3);
  });

  it('builds a closed arrow polygon whose tip is the path end', () => {
    const ring = fatArrow([[117, 34], [117.3, 34], [117.3, 34.3]], 3)!;
    expect(ring.length).toBeGreaterThan(6);
    const tip = ring.reduce((best, p) => (p[1] > best[1] ? p : best));
    expect(tip[0]).toBeCloseTo(117.3, 2);
    expect(tip[1]).toBeCloseTo(34.3, 2);
  });

  it('skips arrows that are too short to draw', () => {
    expect(fatArrow([[117, 34], [117, 34]], 3)).toBeNull();
  });
});

describe('zones', () => {
  const zone: SceneZone = {
    id: 'z',
    side: 'a',
    keyframes: [
      { t: 0, ring: [[0, 0], [1, 0], [0, 1]] },
      { t: 10, ring: [[0, 0], [3, 0], [0, 3]] },
      { t: 20, ring: [[0, 0], [1, 1], [2, 0], [1, -1]] },
    ],
    until: 30,
  };

  it('interpolates matching keyframes and steps otherwise', () => {
    expect(zoneRingAt(zone, -1)).toBeNull();
    expect(zoneRingAt(zone, 5)![1]).toEqual([2, 0]);
    expect(zoneRingAt(zone, 15)).toEqual(zone.keyframes[1]!.ring);
    expect(zoneRingAt(zone, 25)).toHaveLength(4);
    expect(zoneRingAt(zone, 30)).toBeNull();
  });
});

describe('phases', () => {
  it('finds the latest phase that has started', () => {
    const scene = { phases: [{ t: 10 }, { t: 20 }] } as Parameters<typeof activePhaseIndex>[0];
    expect(activePhaseIndex(scene, 5)).toBe(-1);
    expect(activePhaseIndex(scene, 20)).toBe(1);
  });
});
