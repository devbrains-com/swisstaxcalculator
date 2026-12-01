import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { calculateTaxesForTarif } from '../tarif';
import { dineroChf, dineroToNumber } from '~/lib/utils/dinero';

// [FR-LICD-37] official FR income tax barème 2023 (simple cantonal tax per 100 CHF of income,
// amounts rounded to 5 Rappen in the barème: tolerance 0.03 CHF)
const fixture = JSON.parse(
  readFileSync(path.resolve('./data/fixtures/official/fr-income-2023.json')).toString()
) as { rows: [number, number, number][] };

describe('FR official barème 2023', () => {
  test('single and married tax amounts match all rows', async () => {
    const mismatches: string[] = [];
    for (const [income, single, married] of fixture.rows) {
      const ours = await Promise.all(
        [['LEDIG_ALLEINE'], ['VERHEIRATET']].map(async (group) =>
          dineroToNumber(
            await calculateTaxesForTarif(
              7,
              2023,
              group as any,
              'EINKOMMENSSTEUER',
              dineroChf(income)
            )
          )
        )
      );
      if (Math.abs(ours[0] - single) > 0.0301 || Math.abs(ours[1] - married) > 0.0301) {
        mismatches.push(`${income}: ${ours.join('/')} vs ${single}/${married}`);
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
  }, 120_000);
});
