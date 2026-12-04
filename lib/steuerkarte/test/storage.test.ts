import { describe, expect, test } from 'vitest';
import { parseStored } from '../storage';
import type { StoredState } from '../storage';

const limits = {
  maxIncome: 100_000_000,
  maxChildren: 9,
  extraFields: ['essen', 'beruf', 'miete', 'kkkinder', 'uebrige']
};

describe('stored inputs of the browser', () => {
  const state: StoredState = {
    v: 1,
    home: 66,
    income: 160000,
    relationship: 'm',
    children: 2,
    more: {
      persons: [
        { age: 40, confession: 'other' },
        { income: 60000, pension: 'none' }
      ],
      kids: [{ age: 4, care: 9000 }, {}],
      premiums: 8000
    },
    remembered: { pension0: 7200, premiums: 8000 },
    extraFields: ['essen'],
    compare: [261, 1711],
    view: 'k',
    search: 'bfs=66&income=160000&status=m&kids=2'
  };

  test('reads back what was written', () => {
    expect(parseStored(JSON.stringify(state), limits)).toEqual(state);
  });

  test('ignores what is not this format', () => {
    expect(parseStored(null, limits)).toBeUndefined();
    expect(parseStored('', limits)).toBeUndefined();
    expect(parseStored('{broken', limits)).toBeUndefined();
    expect(parseStored('[1,2]', limits)).toBeUndefined();
    expect(parseStored('"text"', limits)).toBeUndefined();
    // another version of the format
    expect(parseStored(JSON.stringify({ ...state, v: 2 }), limits)).toBeUndefined();
  });

  test('invalid fields fall back to their default, valid ones stay', () => {
    const parsed = parseStored(
      JSON.stringify({
        v: 1,
        home: 'Zürich',
        income: -5,
        relationship: 'x',
        children: 40,
        more: { persons: [{ age: 200, pillar3a: 7000 }], wealth: 'viel' },
        remembered: { pension0: 5000, pension1: -1, other: 3, premiums: 2e9 },
        extraFields: ['essen', 'essen', '<script>', 7],
        compare: [261, 261, 'x', -4, 1711, 2, 3],
        view: 'z',
        search: 5
      }),
      limits
    );
    expect(parsed).toEqual({
      v: 1,
      home: null,
      income: null,
      relationship: 's',
      children: 0,
      more: { persons: [{ pillar3a: 7000 }] },
      remembered: { pension0: 5000 },
      extraFields: ['essen'],
      compare: [261, 1711, 2],
      view: null,
      search: ''
    });
  });
});
