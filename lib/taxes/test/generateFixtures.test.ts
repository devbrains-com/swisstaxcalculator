import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, expect, test } from 'vitest';
import { runEstvJobs } from '../estv/generateFixtures';

// Resumable generation of the reference sets (no ESTV requests: the query is simulated)
const fileName = '__test__/resume.json';
const filePath = path.resolve(`./data/fixtures/${fileName}`);
afterAll(() => rmSync(path.dirname(filePath), { recursive: true, force: true }));

type Case = { location: { BfsName: string }; scenario: number; estv: number };
const jobs = Array.from({ length: 120 }, (_, i) => ({
  location: { TaxLocationID: 0, BfsID: 0, CantonID: 0, Canton: 'ZH', BfsName: 'Test' },
  scenario: i
}));
const run = (query: (scenario: number) => number, onlyMissing = false) =>
  runEstvJobs<number, Case & (typeof jobs)[number]>({
    fileName,
    year: 2026,
    source: 'test',
    jobs,
    caseName: (c) => String(c.scenario),
    query: async (job) => ({ ...job, estv: query(job.scenario) }),
    onlyMissing,
    delayMs: 0
  });
const cases = () => JSON.parse(readFileSync(filePath).toString()).cases as Case[];

test('an interrupted run is resumed from its checkpoint, the file is replaced when complete', async () => {
  rmSync(path.dirname(filePath), { recursive: true, force: true });
  let calls = 0;
  await expect(
    run((i) => {
      if (++calls > 105) throw new Error('blocked');
      return i;
    })
  ).rejects.toThrow('blocked');
  expect(existsSync(filePath)).toBe(false);
  expect(existsSync(`${filePath}.partial`)).toBe(true);

  calls = 0;
  await run((i) => (calls++, i));
  expect(calls).toBe(20); // 100 cases of the checkpoint
  expect(cases().map((c) => c.scenario)).toEqual(jobs.map((j) => j.scenario));
  expect(existsSync(`${filePath}.partial`)).toBe(false);
});

test('--missing keeps the existing cases, a checkpoint of another mode is not used', async () => {
  rmSync(path.dirname(filePath), { recursive: true, force: true });
  await run((i) => i); // complete file
  // checkpoint of an interrupted refresh with other results
  writeFileSync(
    `${filePath}.partial`,
    JSON.stringify({ mode: 'refresh', cases: cases().map((c) => ({ ...c, estv: 999 })) })
  );
  let calls = 0;
  await run((i) => (calls++, i + 1000), true);
  expect(calls).toBe(0);
  expect(cases().every((c) => c.estv === c.scenario)).toBe(true);
});
