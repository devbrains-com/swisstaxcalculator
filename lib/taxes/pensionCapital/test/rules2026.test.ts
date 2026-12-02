import { describe, expect, test } from 'vitest';
import { calculatePensionCapitalTaxes } from '..';
import { TaxConfession, TaxInput, TaxRelationship } from '../../typesClient';

/**
 * Special rules of the pension capital taxes 2026, values of the ESTV capital payment calculator
 * (data/fixtures/capital/2026.json) and, where the law is applied against ESTV, the law value
 * (the ESTV value in the comment). Rules and legal references: ../provider.ts
 */
interface Case {
  rule: string;
  cantonId: number;
  locationId: number;
  relationship: TaxRelationship;
  children?: number;
  capital: number;
  confession?: TaxConfession;
  expected: { canton: number; city: number; church?: number; bund?: number };
}

const input = (c: Case): TaxInput => {
  const person = {
    age: 65,
    confession: c.confession ?? 'other',
    income: 0,
    incomeType: 'taxable' as const
  };
  return {
    calculationType: 'capital',
    relationship: c.relationship,
    children: c.children ?? 0,
    fortune: c.capital,
    year: 2026,
    cantonId: c.cantonId,
    locationId: c.locationId,
    persons: ['m', 'rp'].includes(c.relationship) ? [person, { ...person }] : [person]
  };
};

const cases: Case[] = [
  // ESTV values
  {
    // [ZH-ZStB-173.1] rate truncated to 3 decimals, simple tax floored (ESTV: 54 552 / 52 829)
    rule: 'ZH rate of 1/20, capital rounded to 100, rate truncated, simple tax floored',
    cantonId: 26,
    locationId: 1,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 54545, city: 52823, bund: 28394 }
  },
  {
    rule: 'BE married tarif for concubinage with a child, capital rounded to 100',
    cantonId: 4,
    locationId: 301,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 2986, city: 1756, bund: 632 }
  },
  {
    rule: 'LU § 259f 0.5 % / 1.4 %',
    cantonId: 12,
    locationId: 1001,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 24538, city: 38923 }
  },
  {
    rule: 'UR church 0.5 % of the capital',
    cantonId: 22,
    locationId: 1201,
    relationship: 's',
    capital: 250000,
    confession: 'roman',
    expected: { canton: 4750, city: 4513, church: 1025 }
  },
  {
    rule: 'SZ maximum 1.5 % (canton § 36a, municipality § 36)',
    cantonId: 19,
    locationId: 1301,
    relationship: 's',
    capital: 500000,
    expected: { canton: 8250, city: 12750 }
  },
  {
    rule: 'SZ maximum of the unrounded capital, church by the municipal tarif',
    cantonId: 19,
    locationId: 1301,
    relationship: 'm',
    capital: 1234567,
    confession: 'protestant',
    expected: { canton: 20370, city: 31481, church: 4630 }
  },
  {
    rule: 'OW 2/5 of the flat tarif',
    cantonId: 15,
    locationId: 1401,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 28887, city: 43109 }
  },
  {
    rule: 'NW divisor 1.85 for concubinage with a child',
    cantonId: 14,
    locationId: 1501,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 1726, city: 1184 }
  },
  {
    rule: 'GL flat 4 %',
    cantonId: 9,
    locationId: 1630,
    relationship: 's',
    capital: 500000,
    confession: 'christ',
    expected: { canton: 11940, city: 12600, church: 0 }
  },
  {
    rule: 'ZG 30 % / 40 % of the tarif',
    cantonId: 25,
    locationId: 1701,
    relationship: 's',
    capital: 250000,
    expected: { canton: 4411, city: 2688 }
  },
  {
    rule: 'ZG 30 % / 40 % above the threshold 230 600',
    cantonId: 25,
    locationId: 1701,
    relationship: 'm',
    capital: 1234567,
    expected: { canton: 28656, city: 17462 }
  },
  {
    rule: 'ZG married tarif for concubinage with a child',
    cantonId: 25,
    locationId: 1701,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 1246, city: 759 }
  },
  {
    rule: 'FR fixed rates (no coefficient)',
    cantonId: 7,
    locationId: 2008,
    relationship: 's',
    capital: 500000,
    confession: 'christ',
    expected: { canton: 20000, city: 13000 }
  },
  {
    rule: 'FR deduction of 10 000 for families',
    cantonId: 7,
    locationId: 2008,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 1902, city: 1236 }
  },
  {
    // [BS-StG-39] actual capital, church tax 8 % of the simple tax (ESTV: 47 755 / 47 755 / 0)
    rule: 'BS actual capital, church tax in percent of the cantonal tax',
    cantonId: 6,
    locationId: 2701,
    relationship: 'm',
    capital: 1234567,
    confession: 'protestant',
    expected: { canton: 47758, city: 47758, church: 7641 }
  },
  {
    rule: 'BL roman catholic church: percent of the cantonal tax',
    cantonId: 5,
    locationId: 2761,
    relationship: 's',
    capital: 250000,
    confession: 'roman',
    expected: { canton: 5000, city: 2800, church: 410 }
  },
  {
    rule: 'BL christ catholic church: 1/5 of the capital',
    cantonId: 5,
    locationId: 2761,
    relationship: 's',
    capital: 500000,
    confession: 'christ',
    expected: { canton: 14000, city: 7840, church: 700 }
  },
  {
    rule: 'BL maximum 4.5 %, reformed church: 1/5 of the capital',
    cantonId: 5,
    locationId: 2761,
    relationship: 'm',
    capital: 1234567,
    confession: 'protestant',
    expected: { canton: 55556, city: 31111, church: 1728 }
  },
  {
    rule: 'AR own tarif, capital rounded to 100',
    cantonId: 3,
    locationId: 3001,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 49728, city: 61783 }
  },
  {
    rule: 'AI 1/4 of the rate of half the capital',
    cantonId: 2,
    locationId: 3101,
    relationship: 'm',
    capital: 100000,
    expected: { canton: 1402, city: 818 }
  },
  {
    rule: 'SG 2.0 % for families, capital not rounded',
    cantonId: 16,
    locationId: 3201,
    relationship: 'm',
    capital: 1234567,
    confession: 'protestant',
    expected: { canton: 25926, city: 28395, church: 3951 }
  },
  {
    rule: 'GR rate of 1/15 with the divisor 1.9',
    cantonId: 10,
    locationId: 3506,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 1704, city: 1296 }
  },
  {
    // [AG-StGV-29] simple tax floored to the franc (ESTV: 38 402 / 35 792)
    rule: 'AG 30 % of the rate of half the capital, simple tax floored to the franc',
    cantonId: 1,
    locationId: 4001,
    relationship: 'm',
    capital: 1234567,
    expected: { canton: 38401, city: 35792 }
  },
  {
    rule: 'TG 2.0 % for concubinage with a child',
    cantonId: 20,
    locationId: 4401,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 2690, city: 4319 }
  },
  {
    rule: 'TI minimum 2 %',
    cantonId: 21,
    locationId: 5001,
    relationship: 'm',
    capital: 250000,
    expected: { canton: 5000, city: 4550, bund: 3676 }
  },
  {
    rule: 'TI maximum 3 %',
    cantonId: 21,
    locationId: 5001,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 37037, city: 33704 }
  },
  {
    rule: 'VD 1/5 with the quotient 1.8, no LRIPP reduction',
    cantonId: 23,
    locationId: 5401,
    relationship: 'm',
    capital: 1234567,
    expected: { canton: 53646, city: 22843 }
  },
  {
    // [VS-SCC] man aged 65 (50.77 per mille), truncated de-indexation, rate with 4 decimals
    // (ESTV: 5 401 / 5 277)
    rule: 'VS annual benefit of a man aged 65, family reduction 2 %',
    cantonId: 24,
    locationId: 6002,
    relationship: 'm',
    children: 2,
    capital: 250000,
    expected: { canton: 5399, city: 5276 }
  },
  {
    rule: 'NE 52 % rate, minimum 2.5 % of the original capital',
    cantonId: 13,
    locationId: 6404,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 3827, city: 2099 }
  },
  {
    rule: 'GE 1/5 with the rate of half the capital',
    cantonId: 8,
    locationId: 6601,
    relationship: 'm',
    children: 2,
    capital: 250000,
    expected: { canton: 7182, city: 2745 }
  },
  {
    rule: 'JU church: percent of the cantonal tax',
    cantonId: 11,
    locationId: 6702,
    relationship: 's',
    capital: 250000,
    confession: 'roman',
    expected: { canton: 10497, city: 7366, church: 840 }
  },
  {
    rule: 'JU concubinage with a child: tarif of the others',
    cantonId: 11,
    locationId: 6702,
    relationship: 'c',
    children: 1,
    capital: 123456,
    expected: { canton: 4363, city: 3062 }
  },

  // law applied against ESTV
  // [SH-StG-38] uniform 9.9 % above 210 100 (ESTV continues the table: 18 576 / 28 109)
  {
    rule: 'SH uniform top rate 9.9 %',
    cantonId: 17,
    locationId: 2901,
    relationship: 's',
    capital: 1234567,
    expected: { canton: 18577, city: 28110 }
  },
  // [SO-StG-44] 10.5 % of the whole income from 319 900 (ESTV: 81 900 / 88 201)
  {
    rule: 'SO top rate 10.5 % of the whole income',
    cantonId: 18,
    locationId: 2401,
    relationship: 'm',
    capital: 3000000,
    expected: { canton: 81900, city: 88200 }
  },
  // [NW-StG-40] 2.75 % for the whole income from 166 000 (ESTV continues the table: 8 969 / 6 151)
  {
    rule: 'NW top rate 2.75 % of the whole income',
    cantonId: 14,
    locationId: 1501,
    relationship: 's',
    capital: 500000,
    expected: { canton: 8972, city: 6153 }
  },
  // [FR-LICD-39] al. 4 only capital "inférieur à 10'000" is exempt (ESTV: also 10 000, 0 / 0)
  {
    rule: 'FR exemption below 10 000',
    cantonId: 7,
    locationId: 2008,
    relationship: 's',
    capital: 10000,
    expected: { canton: 100, city: 65 }
  },
  // [VS-LF-33b] family reduction max 2 450 (ESTV: 2 440, 197 560 / 197 560)
  {
    rule: 'VS family reduction max 2 450',
    cantonId: 24,
    locationId: 6002,
    relationship: 'm',
    capital: 5000000,
    expected: { canton: 197550, city: 197550 }
  },
  // [TI-LT-35] corrected tarif thresholds (ESTV calculates with its export table: 12 871 / 11 712)
  {
    rule: 'TI tarif of Art. 35 LT',
    cantonId: 21,
    locationId: 5001,
    relationship: 's',
    capital: 500000,
    expected: { canton: 12948, city: 11783 }
  }
];

describe('pension capital rules 2026', () => {
  test.each(cases)('$rule', async (c) => {
    const result = await calculatePensionCapitalTaxes(input(c));
    expect({
      canton: result.taxesIncomeCanton,
      city: result.taxesIncomeCity,
      ...(c.expected.church !== undefined ? { church: result.taxesIncomeChurch } : {}),
      ...(c.expected.bund !== undefined ? { bund: result.taxesIncomeBund } : {})
    }).toEqual(c.expected);
  });
});
