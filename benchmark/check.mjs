// Compares benchmark/results/latest.json with benchmark/baseline.json.
// Fails if the throughput is more than 20 % lower than the baseline (BENCH_TOLERANCE to change).
// "node benchmark/check.mjs --update" stores the latest result as the new baseline.
import { copyFileSync, existsSync, readFileSync } from 'fs';

const latestPath = 'benchmark/results/latest.json';
const baselinePath = 'benchmark/baseline.json';
const tolerance = Number(process.env.BENCH_TOLERANCE ?? 0.2);

if (process.argv.includes('--update')) {
  copyFileSync(latestPath, baselinePath);
  console.log(`Baseline updated from ${latestPath}`);
  process.exit(0);
}
if (!existsSync(baselinePath)) {
  console.log('No baseline, run "yarn bench:baseline" first');
  process.exit(1);
}

const latest = JSON.parse(readFileSync(latestPath).toString());
const baseline = JSON.parse(readFileSync(baselinePath).toString());
const metrics = [
  ['sequentialPerSecond', 'higher'],
  ['batchPerSecond', 'higher'],
  ['batchApiPerSecond', 'higher'],
  ['coldMs', 'lower'],
  ['p95Ms', 'lower']
];

let failed = false;
console.log('metric               baseline      latest    change');
for (const [metric, better] of metrics) {
  if (baseline[metric] === undefined || latest[metric] === undefined) continue;
  const change = (latest[metric] - baseline[metric]) / baseline[metric];
  const regression = better === 'higher' ? change < -tolerance : change > tolerance;
  if (regression) failed = true;
  console.log(
    `${metric.padEnd(20)} ${String(baseline[metric]).padStart(9)} ${String(latest[metric]).padStart(
      11
    )} ${(change * 100).toFixed(1).padStart(8)} % ${regression ? 'REGRESSION' : ''}`
  );
}
process.exit(failed ? 1 : 0);
