import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { runDeterministicDecisionEngine } from '../src/services/deterministicScoring.ts';
import { buildColumnarAndProfile, buildCompactDatasetProfile } from '../src/services/columnarEngine.ts';
import type { CriterionConfig } from '../src/types/decisionPipeline.ts';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function buildMatrix10x8() {
  const criteria: CriterionConfig[] = [
    { id: 'c1', columnName: 'revenue', label: 'Revenue', direction: 'benefit', weight: 0.2, entropyWeight: 0.125, enabled: true },
    { id: 'c2', columnName: 'margin', label: 'Margin', direction: 'benefit', weight: 0.15, entropyWeight: 0.125, enabled: true },
    { id: 'c3', columnName: 'yield_pct', label: 'Yield %', direction: 'benefit', weight: 0.15, entropyWeight: 0.125, enabled: true },
    { id: 'c4', columnName: 'sla_pct', label: 'SLA %', direction: 'benefit', weight: 0.12, entropyWeight: 0.125, enabled: true },
    { id: 'c5', columnName: 'unit_cost', label: 'Unit Cost', direction: 'cost', weight: 0.13, entropyWeight: 0.125, enabled: true },
    { id: 'c6', columnName: 'lead_days', label: 'Lead Days', direction: 'cost', weight: 0.1, entropyWeight: 0.125, enabled: true },
    { id: 'c7', columnName: 'defect_ppm', label: 'Defect PPM', direction: 'cost', weight: 0.08, entropyWeight: 0.125, enabled: true },
    { id: 'c8', columnName: 'esg_score', label: 'ESG Score', direction: 'benefit', weight: 0.07, entropyWeight: 0.125, enabled: true },
  ];
  const alternatives = Array.from({ length: 10 }, (_, i) => ({
    name: `Option_${i + 1}`,
    rowCount: 100 + i * 7,
    values: {
      revenue: 500 + ((i * 73) % 300),
      margin: 18 + ((i * 11) % 20),
      yield_pct: 91 + ((i * 3.7) % 8.5),
      sla_pct: 93 + ((i * 2.1) % 6.5),
      unit_cost: 30 + ((i * 9) % 25),
      lead_days: 10 + ((i * 5) % 24),
      defect_ppm: 120 + ((i * 85) % 500),
      esg_score: 68 + ((i * 13) % 30),
    },
  }));
  return { cohortColumn: 'option', criteria, alternatives };
}

function main() {
  const cpus = os.cpus();
  const hardware = {
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    cpuModel: cpus[0]?.model || 'unknown',
    cpuCores: cpus.length,
    totalMemoryGb: Math.round((os.totalmem() / 1024 ** 3) * 100) / 100,
  };

  const matrix = buildMatrix10x8();

  // Warm up V8 JIT cleanly before timing
  for (let w = 0; w < 3; w++) {
    runDeterministicDecisionEngine(matrix, 'topsis', 'warmup', 1000, 20261221);
  }

  // 1. 10x8 MCDA Scoring + Sensitivity + 1,000 Monte Carlo Trials (20 measured iterations)
  const totalDurations: number[] = [];
  const mcDurations: number[] = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    const res = runDeterministicDecisionEngine(matrix, 'topsis', 'v_bench', 1000, 20261221);
    const totalMs = performance.now() - t0;
    totalDurations.push(totalMs);
    mcDurations.push(res.monteCarlo.durationMs);
  }
  totalDurations.sort((a, b) => a - b);
  mcDurations.sort((a, b) => a - b);

  // 2. Large Dataset Parse / Columnar Profiling Throughput (50,000 rows x 6 columns)
  const rowCount = 50_000;
  const segments = ['North', 'South', 'East', 'West', 'Central'];
  const memBeforeMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 100) / 100;

  let rows: Record<string, unknown>[] | null = new Array(rowCount);
  for (let r = 0; r < rowCount; r++) {
    rows[r] = {
      id: `REC-${r + 1}`,
      segment: segments[r % segments.length],
      date: `2026-${String((r % 12) + 1).padStart(2, '0')}-${String((r % 28) + 1).padStart(2, '0')}`,
      revenue: 1200 + (r % 500) * 3.15,
      cost: 450 + (r % 220) * 1.4,
      defect_ppm: 90 + (r % 40) * 4,
    };
  }

  const p0 = performance.now();
  const built = buildColumnarAndProfile(rows, ['id', 'segment', 'date', 'revenue', 'cost', 'defect_ppm']);
  const compact = buildCompactDatasetProfile({
    meta: {
      id: 'bench_50k',
      name: 'Benchmark 50K',
      sourceFormat: 'csv',
      sizeBytes: rowCount * 64,
      rowCount,
      columnCount: 6,
      importedAt: new Date().toISOString(),
      isBuiltIn: false,
    },
    columnNames: built.columnNames,
    vectors: built.vectors,
    profile: built.profile,
  });
  const profileMs = Math.round((performance.now() - p0) * 100) / 100;
  const memPeakMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 100) / 100;

  // Release dataset references to measure heap reclamation
  rows = null;
  if (typeof globalThis.gc === 'function') {
    globalThis.gc();
  }
  const memAfterReleaseMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 100) / 100;

  const avgTotalMs = Math.round((totalDurations.reduce((a, b) => a + b, 0) / totalDurations.length) * 100) / 100;
  const p95TotalMs = Math.round(percentile(totalDurations, 0.95) * 100) / 100;
  const avgMcMs = Math.round((mcDurations.reduce((a, b) => a + b, 0) / mcDurations.length) * 100) / 100;
  const p95McMs = Math.round(percentile(mcDurations, 0.95) * 100) / 100;
  const rowsPerSec = Math.round((rowCount / Math.max(profileMs / 1000, 0.001)));

  const report = {
    measuredAt: new Date().toISOString(),
    hardware,
    benchmarks: {
      mcda10x8FullWithMc1000: {
        iterationsMeasured: 20,
        avgMs: avgTotalMs,
        p95Ms: p95TotalMs,
        mcOnlyAvgMs: avgMcMs,
        mcOnlyP95Ms: p95McMs,
        deterministicBaseOnlyAvgMs: Math.round(Math.max(0.01, avgTotalMs - avgMcMs) * 100) / 100,
        targetMcdaBaseMs: 12,
        targetMc1000Ms: 38,
      },
      columnarProfiling50kRows: {
        rows: compact.rowCount,
        columns: compact.columnCount,
        durationMs: profileMs,
        throughputRowsPerSec: rowsPerSec,
        heapBeforeMb: memBeforeMb,
        heapPeakMb: memPeakMb,
        heapAfterReleaseMb: memAfterReleaseMb,
      },
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main();
