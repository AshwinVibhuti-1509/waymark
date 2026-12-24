import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PositionFix } from '../../contracts';
import { hereOnPlan, toPlan } from './position';
import { RVCE_CONFIRMED_MODEL, RVCE_OSM_GEOMETRY } from './rvce-osm-campus';

const points: Record<string, [number, number]> = JSON.parse(readFileSync('examples/campus/rvce-confirmed/points.json', 'utf8'));
const source: { elements: { id: string; line: [number, number][] }[] } = JSON.parse(readFileSync('examples/campus/rvce-confirmed/osm-extract.json', 'utf8'));
const NOW = 1_000_000;
const fix = (latitude: number, longitude: number, accuracy = 10, age = 0): PositionFix => ({ position: { latitude, longitude }, accuracy, takenAt: NOW - age });
const [latitude, longitude] = points['main-entrance']!;

describe("a phone's position on the campus plan", () => {
  it('lies where the plan has that point, for every place and every corner of every building', () => {
    expect(Object.keys(points)).toHaveLength(45);
    for (const [id, [lat, lon]] of Object.entries(points)) {
      const drawn = [...RVCE_CONFIRMED_MODEL.nodes.values()].find((node) => node.id === id)!.position;
      const at = toPlan({ latitude: lat, longitude: lon });
      expect(Math.hypot(at.x - drawn.x, at.y - drawn.y), id).toBeLessThan(0.1);
    }
    for (const building of RVCE_OSM_GEOMETRY.buildings) {
      const original = source.elements.find((element) => element.id === building.osm && element.line.length - 1 === building.outline.length);
      building.outline.forEach((corner, i) => {
        if (!original) return;
        const at = toPlan({ latitude: original.line[i]![0], longitude: original.line[i]![1] });
        expect(Math.hypot(at.x - corner.x, at.y - corner.y), building.osm).toBeLessThan(0.1);
      });
    }
  });

  it('is shown with its uncertainty, true to scale', () => {
    const here = hereOnPlan(fix(latitude, longitude, 12), NOW);
    expect(here).toMatchObject({ status: 'shown', metres: 12, radius: 24, old: false });
    // No phone knows its place to the metre, even if it says so.
    expect(hereOnPlan(fix(latitude, longitude, 1), NOW)).toMatchObject({ metres: 5, radius: 10 });
  });

  it('is marked as old when nothing new arrives', () => {
    expect(hereOnPlan(fix(latitude, longitude, 10, 31_000), NOW)).toMatchObject({ status: 'shown', old: true });
  });

  it('is not shown when it says too little or lies outside the campus', () => {
    expect(hereOnPlan(fix(latitude, longitude, 51), NOW)).toEqual({ status: 'too-coarse', metres: 51 });
    expect(hereOnPlan(fix(latitude, longitude, Number.NaN), NOW).status).toBe('too-coarse');
    expect(hereOnPlan(fix(12.9716, 77.5946), NOW)).toEqual({ status: 'elsewhere' });
    expect(hereOnPlan(fix(Number.NaN, longitude), NOW)).toEqual({ status: 'elsewhere' });
  });
});
