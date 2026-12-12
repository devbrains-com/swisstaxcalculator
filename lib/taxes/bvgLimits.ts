// No imports: also used by the fixture generator (ts-node, lib/taxes/estv/bvgFixtures.ts)

/**
 * [BVG] Limits of the mandatory occupational pension (BVV 2 Art. 3a, Art. 5), adjusted together
 * with the AHV pensions (BVG Art. 9): entry threshold (3/4 of the maximal AHV pension), coordination
 * deduction (7/8), upper limit of the insured salary (3 times) and minimal coordinated salary
 * (1/8). Years after the last entry use the latest values.
 * Sources: BSV "Beträge gültig ab dem 1. Januar <year>" / BVV 2 in the version of each year;
 * 2027: decision of the Federal Council of 2.10.2026 (AHV minimum pension 1'280, maximum 2'560),
 * https://www.bsv.admin.ch/dam/de/sd-web/7b0mzel2zpRw/d_neue-Betraege-2027_bf.pdf
 */
const bvgLimits: [
  fromYear: number,
  entry: number,
  coordination: number,
  upper: number,
  min: number
][] = [
  [2027, 23040, 26880, 92160, 3840],
  [2025, 22680, 26460, 90720, 3780],
  [2023, 22050, 25725, 88200, 3675],
  [2021, 21510, 25095, 86040, 3585],
  [2019, 21330, 24885, 85320, 3555],
  [2015, 21150, 24675, 84600, 3525],
  [2013, 21060, 24570, 84240, 3510],
  [2011, 20880, 24360, 83520, 3480],
  [2009, 20520, 23940, 82080, 3420]
];

/** BVG limits of a year: entry threshold, coordination deduction, upper limit, minimal coordinated salary */
export const getBvgLimits = (year: number) => {
  const [, entry, coordination, upper, min] =
    bvgLimits.find(([fromYear]) => year >= fromYear) ?? bvgLimits[bvgLimits.length - 1];
  return { entry, coordination, upper, min };
};
