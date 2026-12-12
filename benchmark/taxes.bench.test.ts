import { mkdirSync, writeFileSync } from 'fs';
import path from 'path';
import { Session } from 'inspector';
import { performance } from 'perf_hooks';
import { test } from 'vitest';
import { createBenchmarkInputs } from './inputs';
import { calculateTaxes, calculateTaxesBatch } from '../lib/taxes';

/**
 * Benchmark of the tax calculation (run with "yarn bench"; skipped in the normal test run).
 * - cold: first calculations incl. loading of the data (first 500 inputs)
 * - sequential: one calculation after the other (warm)
 * - batch: all calculations started at once (Promise.all, warm)
 * - batchApi: calculateTaxesBatch (data loaded once, synchronous calculations)
 * Results: benchmark/results/latest.json, compared with benchmark/baseline.json by "yarn bench:check".
 */
const enabled = process.env.BENCH === '1';
const COUNT = Number(process.env.BENCH_COUNT ?? 20000);

const measure = async (run: () => Promise<unknown>) => {
  const start = performance.now();
  await run();
  return performance.now() - start;
};

test.skipIf(!enabled)(
  'benchmark',
  async () => {
    const inputs = createBenchmarkInputs(COUNT);
    const coldInputs = inputs.slice(0, 500);

    const coldMs = await measure(async () => {
      for (const input of coldInputs) await calculateTaxes(input);
    });

    // Warm up the JIT
    for (const input of inputs.slice(0, 2000)) await calculateTaxes(input);

    // PROFILE=1: CPU profile of the sequential run (benchmark/results/sequential.cpuprofile)
    const session = process.env.PROFILE === '1' ? new Session() : undefined;
    const post = (method: string, params?: object) =>
      new Promise<any>((resolve, reject) =>
        session?.post(method, params ?? {}, (err, result) => (err ? reject(err) : resolve(result)))
      );
    if (session) {
      session.connect();
      await post('Profiler.enable');
      await post('Profiler.start');
    }

    const latencies: number[] = [];
    const sequentialMs = await measure(async () => {
      for (const input of inputs) {
        const start = performance.now();
        await calculateTaxes(input);
        latencies.push(performance.now() - start);
      }
    });

    if (session) {
      const { profile } = await post('Profiler.stop');
      mkdirSync(path.resolve('./benchmark/results'), { recursive: true });
      writeFileSync(
        path.resolve('./benchmark/results/sequential.cpuprofile'),
        JSON.stringify(profile)
      );
      session.disconnect();
    }

    const batchMs = await measure(() => Promise.all(inputs.map((input) => calculateTaxes(input))));
    const batchApiMs = await measure(() => calculateTaxesBatch(inputs));

    latencies.sort((a, b) => a - b);
    const percentile = (p: number) => latencies[Math.floor((latencies.length - 1) * p)];
    const result = {
      date: new Date().toISOString(),
      node: process.version,
      count: COUNT,
      coldMs: Math.round(coldMs),
      sequentialMs: Math.round(sequentialMs),
      sequentialPerSecond: Math.round((COUNT / sequentialMs) * 1000),
      batchMs: Math.round(batchMs),
      batchPerSecond: Math.round((COUNT / batchMs) * 1000),
      batchApiMs: Math.round(batchApiMs),
      batchApiPerSecond: Math.round((COUNT / batchApiMs) * 1000),
      p50Ms: Number(percentile(0.5).toFixed(4)),
      p95Ms: Number(percentile(0.95).toFixed(4)),
      p99Ms: Number(percentile(0.99).toFixed(4))
    };
    mkdirSync(path.resolve('./benchmark/results'), { recursive: true });
    writeFileSync(path.resolve('./benchmark/results/latest.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  },
  600_000
);
