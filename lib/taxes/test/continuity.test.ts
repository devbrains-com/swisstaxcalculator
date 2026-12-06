import { readFileSync } from 'fs';
import { describe, expect, test } from 'vitest';
import {
  ContinuityFile,
  createMunicipalityContinuity,
  getContinuityTargets,
  listsTargetMunicipalities,
  loadContinuityFile,
  loadMunicipalityContinuity
} from '../continuity';
import { getParsedTaxYears } from '../helpers';
import { loadLocations } from '../location';
import { taxMapGeometryYears } from '../taxMapYears';

const synthetic: ContinuityFile = {
  target: 2030,
  generatedAt: '2029-12-01',
  sources: [],
  pending: [],
  notes: [],
  years: {
    '2028': {
      // 10 + 11 -> 50 (merger, 11 the largest), 20 -> 21 (incorporation), 30 continues
      moved: { '10': 50, '11': 50, '20': 21 },
      representative: { '50': 11, '21': [21, 'area'] },
      population: { '10': 100, '11': 300 },
      territory: { '30': [[21, '2029-01-01']] },
      stale: { '20': '2028-01-01' }
    }
  }
};

describe('createMunicipalityContinuity', () => {
  const c = createMunicipalityContinuity(synthetic, 2028, [10, 11, 20, 21, 30]);

  test('maps the municipalities of the tax year to the target year', () => {
    expect([10, 11, 20, 21, 30].map(c.toTarget)).toEqual([50, 50, 21, 21, 30]);
    expect(c.toTarget(99)).toBeUndefined();
    expect(c.targetIds()).toEqual([21, 30, 50]);
  });

  test('lists the predecessors of a target municipality', () => {
    expect(c.predecessors(50)).toEqual([10, 11]);
    expect(c.predecessors(21)).toEqual([20, 21]);
    expect(c.predecessors(30)).toEqual([30]);
    expect(c.predecessors(10)).toEqual([]);
  });

  test('picks the representative predecessor and its basis', () => {
    expect([c.representative(50), c.representativeBasis(50)]).toEqual([11, 'population']);
    expect([c.representative(21), c.representativeBasis(21)]).toEqual([21, 'area']);
    expect([c.representative(30), c.representativeBasis(30)]).toEqual([30, 'single']);
    expect(c.representative(10)).toBeUndefined();
  });

  test('population weights of the predecessors, partial territory and stale records', () => {
    expect(c.weights(50)).toEqual([
      [10, 0.25],
      [11, 0.75]
    ]);
    expect(c.weights(30)).toEqual([[30, 1]]);
    expect(c.weights(21)).toBeUndefined(); // no population
    expect(c.weights(10)).toBeUndefined();
    expect(c.population(11)).toBe(300);
    expect(c.partialTerritory(30)).toEqual([[21, '2029-01-01']]);
    expect(c.partialTerritory(50)).toEqual([]);
    expect([c.staleSince(20), c.staleSince(21)]).toEqual(['2028-01-01', undefined]);
  });

  test('rejects a tax year without continuity', () => {
    expect(() => createMunicipalityContinuity(synthetic, 2029, [])).toThrow(/2029/);
  });
});

/** Municipality ids of the map geometry of a year (public/geo/ch-<year>.topo.json) */
const geometryIds = (year: number) =>
  new Set<number>(
    JSON.parse(
      readFileSync(`./public/geo/ch-${year}.topo.json`).toString()
    ).objects.municipalities.geometries.map((geometry: { id: number | string }) =>
      Number(geometry.id)
    )
  );

// Areas without inhabitants and without taxes of their own (Staatswald Galm, comunanze TI)
const withoutTaxes = [2391, 5391, 5394];

describe('continuity data (data/parsed/continuity/)', () => {
  const targets = getContinuityTargets();

  test('a continuity file for every map geometry year and 2027', () => {
    expect(targets).toEqual(expect.arrayContaining([...taxMapGeometryYears, 2027]));
  });

  describe.each(targets)('target %i', (target) => {
    const ids = geometryIds(target);
    const years = getParsedTaxYears().filter((year) => year <= target);

    test('covers every tax year up to the target', async () => {
      const file = await loadContinuityFile(target);
      expect(Object.keys(file.years).map(Number)).toEqual(years);
    });

    test.each(years)(
      'every municipality of %i is on the map, every map municipality has one',
      async (year) => {
        const c = await loadMunicipalityContinuity(year, target);
        const mapped = c.targetIds();
        expect(mapped.filter((id) => !ids.has(id))).toEqual([]);
        expect([...ids].filter((id) => !mapped.includes(id) && !withoutTaxes.includes(id))).toEqual(
          []
        );
        for (const id of mapped) {
          const representative = c.representative(id) as number;
          expect(c.predecessors(id)).toContain(representative);
          expect(c.toTarget(representative)).toBe(id);
          // every merged municipality can be weighted by the population of its predecessors
          const weights = c.weights(id);
          expect(weights?.map(([from]) => from)).toEqual(c.predecessors(id));
          expect(weights?.reduce((acc, [, w]) => acc + w, 0)).toBeCloseTo(1, 10);
        }
      }
    );
  });

  test('the tax data of a year list exactly the municipalities of its map, or not', async () => {
    const none = { moved: {}, representative: {} };
    // a list of a year in preparation: records the BFS has ended, numbers that moved
    expect(listsTargetMunicipalities(undefined, [1, 2], [1, 2])).toBe(false);
    expect(listsTargetMunicipalities({ ...none, moved: { 2: 3 } }, [1, 2], [1, 3])).toBe(false);
    expect(listsTargetMunicipalities({ ...none, stale: { 2: '2027-01-01' } }, [1, 2], [1, 2])).toBe(
      false
    );
    // a merged municipality is missing and its predecessors are gone: no stale record, nothing
    // moved, and still not the list of the map
    expect(listsTargetMunicipalities(none, [1, 2], [1, 2, 3])).toBe(false);
    // one too many, the same number twice
    expect(listsTargetMunicipalities(none, [1, 2, 3], [1, 2])).toBe(false);
    expect(listsTargetMunicipalities(none, [1, 2, 2], [1, 2, 3])).toBe(false);
    expect(listsTargetMunicipalities(none, [2, 1, 3], [1, 2, 3])).toBe(true);

    // the data: 2026 is the list of its map, 2027 is not yet (23 ended records)
    const check = async (target: number, drop?: number) => {
      const file = await loadContinuityFile(target);
      const own = (await loadLocations(target)).list.map((location) => location.BfsID);
      const before = await loadMunicipalityContinuity(target - 1, target);
      // what the earlier year continues in is the taxable part of the geometry
      expect(before.targetIds()).toEqual(
        [...geometryIds(target)].filter((id) => !withoutTaxes.includes(id)).sort((a, b) => a - b)
      );
      return listsTargetMunicipalities(
        file.years[String(target)],
        own.filter((id) => id !== drop),
        before.targetIds()
      );
    };
    expect(await check(2026)).toBe(true);
    expect(await check(2027)).toBe(false);
    // Fétigny-Ménières (2056, merged 2026) missing from the list of 2026: not the list of the map
    expect(await check(2026, 2056)).toBe(false);
  });

  test('mergers and the change of canton of Moutier', async () => {
    const c2025 = await loadMunicipalityContinuity(2025, 2026);
    // Fétigny + Ménières = Fétigny-Ménières (2026)
    expect(c2025.predecessors(2056)).toEqual([2016, 2027]);
    // Moutier BE (700) -> JU (6831) on 1.1.2026
    expect(c2025.toTarget(700)).toBe(6831);
    // Halten and Oekingen incorporated into Kriegstetten: Kriegstetten keeps its number
    expect(c2025.predecessors(2525)).toEqual([2520, 2525, 2529]);

    // Glarus 2011: 25 municipalities -> Glarus Nord (1630), Glarus (1632), Glarus Süd (1631)
    if (!getParsedTaxYears().includes(2010)) return;
    const c2010 = await loadMunicipalityContinuity(2010, 2026);
    const glarus = [1630, 1631, 1632].flatMap((id) => c2010.predecessors(id));
    expect(glarus).toHaveLength(25);
  });

  test('2027: approved mutations of the BFS (in force 1.1.2027)', async () => {
    const c = await loadMunicipalityContinuity(2026, 2027);
    expect(c.predecessors(718)).toEqual([703, 707]); // Clairval = Reconvilier + Saules
    expect(c.predecessors(1069)).toEqual([1056, 1069]); // Greppen -> Weggis
    expect(c.predecessors(5675)).toEqual([5669, 5675]); // Curtilles -> Lucens
    expect(c.predecessors(5940)).toEqual([5871, 5872, 5873]); // La Vallée de Joux
    expect(c.predecessors(5428)).toEqual([5428, 5436, 5437]); // Saint-Oyens, Saubraz -> Gimel
    expect(c.predecessors(5941)).toEqual([5919, 5930]); // Mathod-Suscévaz
    expect(c.predecessors(6078)).toEqual([6052, 6057, 6061]); // Unnergoms
    expect(c.predecessors(6297)).toEqual([6004, 6281, 6297]); // Baltschieder, Eggerberg -> Visp
    expect(c.representative(1069)).toBe(1069); // Weggis is larger than Greppen
  });

  test('historical population of the predecessors (BFS Bilanz, state of the tax year)', async () => {
    if (!getParsedTaxYears().includes(2019)) return;
    // Verzasca (17.10.2020): Brione, Corippo, Frasco, Sonogno, Vogorno on 1.1.2019
    const c = await loadMunicipalityContinuity(2019, 2026);
    expect(c.predecessors(5399)).toEqual([5095, 5102, 5105, 5129, 5135]);
    expect([5095, 5102, 5105, 5129, 5135].map(c.population)).toEqual([177, 11, 112, 86, 282]);
    expect(c.representative(5399)).toBe(5135); // Vogorno
    // ... and parts of Lavertezzo and Cugnasco-Gerra (18.10.2020), not among the predecessors
    expect(c.partialTerritory(5399)).toEqual([
      [5112, '2020-10-18'],
      [5138, '2020-10-18']
    ]);
    expect((await loadMunicipalityContinuity(2021, 2026)).partialTerritory(5399)).toEqual([]);
  });

  test('a municipality that absorbs others during the year: its population before the merger', async () => {
    if (!getParsedTaxYears().includes(2017)) return;
    // Bellinzona (5002) absorbs 12 municipalities on 2.4.2017: the BFS sheet 2017 is in the
    // boundaries of its end (42'901 on 1 January); the tax year 2017 Bellinzona had 18'347
    // residents (31.12.2016)
    const c = await loadMunicipalityContinuity(2017, 2026);
    const from = c.predecessors(5002);
    expect(from).toHaveLength(13);
    const residents = from.map((id) => c.population(id) as number);
    expect(c.population(5002)).toBe(18347);
    expect(residents.reduce((acc, value) => acc + value, 0)).toBe(42901);
    const weight = c.weights(5002)?.find(([id]) => id === 5002)?.[1] as number;
    expect(weight).toBeCloseTo(18347 / 42901, 10); // 42.8 %, not 63.6 %
  });

  test('2027: ESTV lists Moutier as BE 700, a stale Bern record on JU 6831', async () => {
    const c = await loadMunicipalityContinuity(2027, 2027);
    expect(c.toTarget(700)).toBe(6831);
    expect(c.staleSince(700)).toBe('2026-01-01');
    const fresh = await loadMunicipalityContinuity(2026, 2026);
    expect(fresh.toTarget(6831)).toBe(6831);
    expect(fresh.staleSince(6831)).toBeUndefined();
  });
});
