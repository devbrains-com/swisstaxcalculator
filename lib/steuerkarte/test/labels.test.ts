import { describe, expect, it } from 'vitest';
import {
  cantonCapitals,
  isMajorPlace,
  labelPriority,
  labelThreshold,
  placeLabels
} from '../labels';
import type { LabelCandidate } from '../labels';

const label = (id: number, x: number, y: number, width = 40, forced = false): LabelCandidate => ({
  id,
  x,
  y,
  width,
  height: 12,
  forced
});
const bounds: [number, number, number, number] = [0, 0, 400, 300];

describe('labelPriority', () => {
  it('counts a canton capital triple', () => {
    expect(labelPriority(1201, 9000)).toBe(27000); // Altdorf
    expect(labelPriority(1024, 9000)).toBe(9000);
    expect(cantonCapitals.size).toBe(26);
  });

  it('draws cities and capitals larger', () => {
    expect(isMajorPlace(230, 120000)).toBe(true); // Winterthur
    expect(isMajorPlace(3101, 6000)).toBe(true); // Appenzell
    expect(isMajorPlace(1024, 31000)).toBe(false);
  });
});

describe('labelThreshold', () => {
  it('needs less priority the larger the map is drawn', () => {
    const densities = [1.2, 1.3, 2.6, 5, 10, 30];
    const thresholds = densities.map(labelThreshold);
    for (let i = 1; i < thresholds.length; i++)
      expect(thresholds[i]).toBeLessThan(thresholds[i - 1]);
  });

  it('shows the large cities at the full view and nearly every place at the closest zoom', () => {
    // a phone at the full view: the five largest cities (Bern 140 000)
    expect(labelThreshold(0.37)).toBe(130000);
    expect(labelThreshold(1.3)).toBe(60000);
    // the closest zoom of a desktop map: a village of 100 people
    expect(labelThreshold(31)).toBeLessThan(100);
  });

  it('names more on a narrow map at the same density', () => {
    expect(labelThreshold(0.9, 390)).toBeLessThan(labelThreshold(0.9, 900));
    expect(labelThreshold(0.9, 1400)).toBe(labelThreshold(0.9, 900));
    // a phone zoomed in 2.5 times: the cities and canton capitals
    expect(labelThreshold(0.37 * 2.5, 390)).toBeLessThan(60000);
  });
});

describe('placeLabels', () => {
  it('keeps the order and leaves out a name that would overlap one placed before', () => {
    const shown = placeLabels([label(1, 100, 100), label(2, 120, 104), label(3, 200, 100)], {
      bounds
    });
    expect(shown).toEqual([1, 3]);
  });

  it('keeps the padding between names', () => {
    // 40 px wide: 100 ± 20, the next one starts at 141 - 20 = 121, padding 2 on both sides
    expect(placeLabels([label(1, 100, 100), label(2, 141, 100)], { bounds })).toEqual([1]);
    expect(placeLabels([label(1, 100, 100), label(2, 145, 100)], { bounds })).toEqual([1, 2]);
    expect(placeLabels([label(1, 100, 100), label(2, 141, 100)], { bounds, padding: 0 })).toEqual([
      1, 2
    ]);
  });

  it('keeps reserved areas (pins, controls) free', () => {
    const shown = placeLabels([label(1, 100, 100), label(2, 300, 100)], {
      bounds,
      reserved: [[90, 90, 110, 110]]
    });
    expect(shown).toEqual([2]);
  });

  it('only shows names that fit completely inside the bounds', () => {
    const shown = placeLabels([label(1, 10, 100), label(2, 200, 5), label(3, 200, 150)], {
      bounds
    });
    expect(shown).toEqual([3]);
  });

  it('always shows forced names, the others avoid them', () => {
    const shown = placeLabels(
      [label(1, 100, 100, 40, true), label(2, 100, 100, 40, true), label(3, 110, 100)],
      { bounds, reserved: [[90, 90, 110, 110]] }
    );
    expect(shown).toEqual([1, 2]);
  });

  it('finds collisions across the cells of the grid', () => {
    // a long name spans several cells, a short one in a cell far from its centre
    const shown = placeLabels([label(1, 200, 100, 300), label(2, 340, 100, 10)], { bounds });
    expect(shown).toEqual([1]);
  });

  it('places hundreds of names quickly', () => {
    const many = Array.from({ length: 2000 }, (_, i) =>
      label(i, (i * 37) % 1400, (i * 53) % 900, 30 + (i % 50))
    );
    const start = performance.now();
    const shown = placeLabels(many, { bounds: [0, 0, 1400, 900] });
    expect(performance.now() - start).toBeLessThan(50);
    expect(shown.length).toBeGreaterThan(50);
  });
});
