import type { DeterministicScoreResult } from '../types/decisionPipeline.ts';

export const CHART_PALETTE = {
  navy: '#102A43',
  blue: '#2B7DE9',
  blueSoft: '#DCEAFE',
  teal: '#2A9D8F',
  orange: '#E07A3F',
  amber: '#D97706',
  gray: '#9FB3C8',
  slate: '#486581',
  muted: '#627D98',
  grid: '#E2E8F0',
};

export const CHART_SERIES_COLORS = [
  CHART_PALETTE.blue,
  CHART_PALETTE.teal,
  CHART_PALETTE.navy,
  CHART_PALETTE.orange,
  CHART_PALETTE.amber,
  CHART_PALETTE.gray,
];

export interface PeriodPoint {
  label: string;
  income: number;
  expense: number;
  net: number;
  growthPct: number;
  volume: number;
  target: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface ExpenseMeterItem {
  id: string;
  label: string;
  pct: number;
  spend: number;
  budget: number;
  color: string;
}

export interface RankedListItem {
  rank: number;
  label: string;
  subtitle: string;
  value: number;
  formattedValue: string;
  score: number | null;
}

export interface LedgerEntry {
  id: string;
  date: string;
  description: string;
  category: string;
  type: 'credit' | 'debit';
  amount: number;
  runningBalance: number;
}

export interface VennCounts {
  labelA: string;
  labelB: string;
  labelC: string;
  onlyA: number;
  onlyB: number;
  onlyC: number;
  ab: number;
  ac: number;
  bc: number;
  abc: number;
  totalA: number;
  totalB: number;
  totalC: number;
}

export interface ScatterPoint {
  x: number;
  y: number;
  size: number;
  label: string;
  group: string;
}

export interface RadarSeries {
  name: string;
  color: string;
  values: number[]; // normalized 0..100
}

export interface DashboardChartData {
  sourceColumns: {
    periodCol: string;
    categoryCol: string;
    incomeCol: string;
    expenseCol: string;
    secondaryCol: string;
    riskCol: string;
    slaCol: string;
  };
  totals: {
    income: number;
    expense: number;
    balance: number;
    growthLatestPct: number;
    growthAvgPct: number;
    rowCount: number;
  };
  periodSeries: PeriodPoint[];
  expenseMeters: ExpenseMeterItem[];
  mostViewed: RankedListItem[];
  ledger: LedgerEntry[];
  // 14 chart datasets
  verticalBars: { label: string; value: number; color: string }[];
  scatter: {
    xLabel: string;
    yLabel: string;
    points: ScatterPoint[];
    slope: number;
    intercept: number;
    r2: number;
  };
  stackedHorizontal: {
    categories: string[];
    keys: { key: string; label: string; color: string }[];
    rows: { label: string; values: number[] }[];
  };
  multiLine: {
    labels: string[];
    series: { label: string; color: string; values: number[] }[];
  };
  areaSeries: { labels: string[]; values: number[]; label: string };
  bubbles: {
    xLabel: string;
    yLabel: string;
    sizeLabel: string;
    points: { x: number; y: number; rValue: number; label: string; color: string }[];
  };
  candles: PeriodPoint[];
  comboBarLine: {
    labels: string[];
    barLabel: string;
    lineLabel: string;
    bars: number[];
    line: number[];
  };
  groupedBars: {
    categories: string[];
    series: { label: string; color: string; values: number[] }[];
  };
  pieSlices: { label: string; value: number; color: string }[];
  donutSlices: { label: string; value: number; color: string; pct: number }[];
  donutTotal: number;
  venn: VennCounts;
  pyramid: { label: string; value: number; pct: number; color: string }[];
  radar: {
    axes: string[];
    series: RadarSeries[];
  };
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[$,%\s,]/g, '');
    if (cleaned === '') return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isBoolTrue(v: unknown): boolean {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') {
    const s = v.toLowerCase().trim();
    return s === 'true' || s === 'yes' || s === '1';
  }
  return false;
}

function formatCompactCurrency(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

function detectColumns(records: Record<string, unknown>[]) {
  const sample = records.slice(0, Math.min(200, records.length));
  const keys = sample.length > 0 ? Object.keys(sample[0]) : [];
  const numericCols: string[] = [];
  const stringCols: string[] = [];
  const boolCols: string[] = [];

  for (const k of keys) {
    let nCount = 0;
    let bCount = 0;
    let nonNull = 0;
    for (const r of sample) {
      const v = r[k];
      if (v === null || v === undefined || v === '') continue;
      nonNull++;
      if (typeof v === 'boolean') bCount++;
      else if (toNum(v) !== null) nCount++;
    }
    if (nonNull === 0) continue;
    if (bCount / nonNull >= 0.8) boolCols.push(k);
    else if (nCount / nonNull >= 0.75) numericCols.push(k);
    else stringCols.push(k);
  }

  const pick = (candidates: string[], patterns: RegExp[], fallback?: string) => {
    for (const p of patterns) {
      const found = candidates.find((c) => p.test(c));
      if (found) return found;
    }
    return fallback ?? candidates[0] ?? '';
  };

  const periodCol = pick(keys, [/^period$/i, /^date$/i, /month/i, /quarter/i, /time/i, /year/i], stringCols[0] || keys[0]);
  const categoryCol = pick(
    stringCols.filter((c) => c !== periodCol),
    [/^vendor$/i, /name/i, /item/i, /product/i, /category/i, /cohort/i, /region/i, /segment/i, /entity/i],
    stringCols.find((c) => c !== periodCol) || periodCol
  );
  const incomeCol = pick(numericCols, [/^income$/i, /^revenue$/i, /sales/i, /amount/i, /value/i, /profit/i, /total/i], numericCols[0]);
  const expenseCol = pick(
    numericCols.filter((c) => c !== incomeCol),
    [/^expense$/i, /^cost$/i, /spend/i, /loss/i, /budget/i],
    numericCols.find((c) => c !== incomeCol) || incomeCol
  );
  const secondaryCol = pick(
    numericCols.filter((c) => c !== incomeCol && c !== expenseCol),
    [/sla/i, /margin/i, /score/i, /reliability/i, /growth/i, /volume/i],
    numericCols.find((c) => c !== incomeCol && c !== expenseCol) || incomeCol
  );
  const riskCol = pick(numericCols, [/risk/i, /error/i, /cost/i, /latency/i, /loss/i], expenseCol);
  const slaCol = pick(numericCols, [/sla/i, /reliability/i, /uptime/i, /quality/i, /accuracy/i, /margin/i], secondaryCol);

  return { keys, numericCols, stringCols, boolCols, periodCol, categoryCol, incomeCol, expenseCol, secondaryCol, riskCol, slaCol };
}

function computeOLS(points: { x: number; y: number }[]) {
  if (points.length < 2) return { slope: 0, intercept: 0, r2: 0 };
  const n = points.length;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const slope = denX > 1e-12 ? num / denX : 0;
  const intercept = meanY - slope * meanX;
  const r2 = denX > 1e-12 && denY > 1e-12 ? (num * num) / (denX * denY) : 0;
  return { slope, intercept, r2: Math.max(0, Math.min(1, r2)) };
}

export function buildDashboardChartData(
  records: Record<string, unknown>[],
  scoreResult: DeterministicScoreResult | null
): DashboardChartData {
  // Cap working sample for instant SVG rendering even on huge uploads
  const step = records.length > 2000 ? Math.ceil(records.length / 2000) : 1;
  const sample = step === 1 ? records : records.filter((_, i) => i % step === 0);
  const cols = detectColumns(sample);

  const hasExactPortfolio =
    cols.keys.includes('cloud_ops_budget') &&
    cols.keys.includes('vendor_contracts_budget') &&
    cols.keys.includes('rd_allocation_budget');

  // 1. Period aggregation
  const periodMap = new Map<
    string,
    {
      income: number;
      expense: number;
      volume: number;
      target: number;
      opens: number[];
      highs: number[];
      lows: number[];
      closes: number[];
      growths: number[];
      count: number;
    }
  >();

  for (let i = 0; i < sample.length; i++) {
    const r = sample[i];
    const pKey = cols.periodCol && r[cols.periodCol] != null ? String(r[cols.periodCol]).slice(0, 12) : `P${Math.floor(i / Math.max(1, Math.ceil(sample.length / 12))) + 1}`;
    if (!periodMap.has(pKey)) {
      periodMap.set(pKey, { income: 0, expense: 0, volume: 0, target: 0, opens: [], highs: [], lows: [], closes: [], growths: [], count: 0 });
    }
    const bucket = periodMap.get(pKey)!;
    const inc = toNum(r[cols.incomeCol]) ?? 0;
    const exp = cols.expenseCol !== cols.incomeCol ? toNum(r[cols.expenseCol]) ?? 0 : inc * 0.65;
    bucket.income += inc;
    bucket.expense += exp;
    bucket.volume += toNum(r['volume']) ?? Math.max(1, Math.abs(inc) * 0.01);
    bucket.target += toNum(r['target_income']) ?? inc * 0.96;
    const g = toNum(r['growth_pct']);
    if (g !== null) bucket.growths.push(g);
    bucket.opens.push(toNum(r['open_idx']) ?? inc);
    bucket.highs.push(toNum(r['high_idx']) ?? inc);
    bucket.lows.push(toNum(r['low_idx']) ?? inc);
    bucket.closes.push(toNum(r['close_idx']) ?? inc);
    bucket.count++;
  }

  let periodEntries = Array.from(periodMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (periodEntries.length > 12) {
    // Bin into 12 clean executive intervals
    const binSize = Math.ceil(periodEntries.length / 12);
    const binned: typeof periodEntries = [];
    for (let i = 0; i < periodEntries.length; i += binSize) {
      const slice = periodEntries.slice(i, i + binSize);
      const label = slice[0][0];
      const merged = slice.reduce(
        (acc, [, b]) => {
          acc.income += b.income;
          acc.expense += b.expense;
          acc.volume += b.volume;
          acc.target += b.target;
          acc.opens.push(...b.opens);
          acc.highs.push(...b.highs);
          acc.lows.push(...b.lows);
          acc.closes.push(...b.closes);
          acc.growths.push(...b.growths);
          acc.count += b.count;
          return acc;
        },
        { income: 0, expense: 0, volume: 0, target: 0, opens: [] as number[], highs: [] as number[], lows: [] as number[], closes: [] as number[], growths: [] as number[], count: 0 }
      );
      binned.push([label, merged]);
    }
    periodEntries = binned;
  }

  const periodSeries: PeriodPoint[] = periodEntries.map(([label, b], idx, arr) => {
    const prevInc = idx > 0 ? arr[idx - 1][1].income : b.income;
    const computedGrowth =
      b.growths.length > 0
        ? Math.round((b.growths.reduce((s, v) => s + v, 0) / b.growths.length) * 10) / 10
        : prevInc !== 0
          ? Math.round(((b.income - prevInc) / Math.abs(prevInc)) * 1000) / 10
          : 0;
    const avg = (xs: number[]) => (xs.length > 0 ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
    const hasExplicitOhlc = cols.keys.includes('open_idx') && cols.keys.includes('high_idx');
    const open = hasExplicitOhlc ? Math.round(avg(b.opens) * 10) / 10 : Math.round((b.opens[0] ?? b.income) * 10) / 10;
    const close = hasExplicitOhlc ? Math.round(avg(b.closes) * 10) / 10 : Math.round((b.closes[b.closes.length - 1] ?? b.income) * 10) / 10;
    const high = hasExplicitOhlc
      ? Math.round(avg(b.highs) * 10) / 10
      : Math.round(Math.max(open, close, ...(b.highs.length ? b.highs : [b.income])) * 10) / 10;
    const low = hasExplicitOhlc
      ? Math.round(avg(b.lows) * 10) / 10
      : Math.round(Math.min(open, close, ...(b.lows.length ? b.lows : [b.income])) * 10) / 10;

    return {
      label: label.length > 7 && label.includes('-') ? label.slice(2, 7) : label,
      income: Math.round(b.income),
      expense: Math.round(b.expense),
      net: Math.round(b.income - b.expense),
      growthPct: computedGrowth,
      volume: Math.round(b.volume),
      target: Math.round(b.target),
      open,
      high,
      low,
      close,
    };
  });

  const totalIncome = periodSeries.reduce((s, p) => s + p.income, 0);
  const totalExpense = periodSeries.reduce((s, p) => s + p.expense, 0);
  const lastRowBalance = toNum(sample[sample.length - 1]?.['net_balance']);
  const balance = lastRowBalance !== null ? Math.round(lastRowBalance) : Math.round(totalIncome - totalExpense);
  const growthLatestPct = periodSeries.length > 0 ? periodSeries[periodSeries.length - 1].growthPct : 0;
  const growthAvgPct =
    periodSeries.length > 0
      ? Math.round((periodSeries.reduce((s, p) => s + p.growthPct, 0) / periodSeries.length) * 10) / 10
      : 0;

  // 2. Category aggregation (for Bar, Stacked, Pie, Donut, Grouped, Radar, Ranked list)
  const catMap = new Map<
    string,
    {
      income: number;
      expense: number;
      riskSum: number;
      slaSum: number;
      relSum: number;
      growthSum: number;
      volume: number;
      count: number;
    }
  >();

  for (const r of sample) {
    const cName = cols.categoryCol && r[cols.categoryCol] != null ? String(r[cols.categoryCol]).slice(0, 22) : 'Group';
    if (!catMap.has(cName)) {
      catMap.set(cName, { income: 0, expense: 0, riskSum: 0, slaSum: 0, relSum: 0, growthSum: 0, volume: 0, count: 0 });
    }
    const c = catMap.get(cName)!;
    const inc = toNum(r[cols.incomeCol]) ?? 0;
    const exp = cols.expenseCol !== cols.incomeCol ? toNum(r[cols.expenseCol]) ?? 0 : inc * 0.65;
    c.income += inc;
    c.expense += exp;
    c.riskSum += toNum(r[cols.riskCol]) ?? 25;
    c.slaSum += toNum(r[cols.slaCol]) ?? 95;
    c.relSum += toNum(r['reliability_score']) ?? toNum(r[cols.secondaryCol]) ?? 90;
    c.growthSum += toNum(r['growth_pct']) ?? 5;
    c.volume += toNum(r['volume']) ?? 100;
    c.count++;
  }

  const catEntries = Array.from(catMap.entries())
    .sort((a, b) => Math.abs(b[1].income) - Math.abs(a[1].income))
    .slice(0, 7);

  // 3. Expense circular meters (exact 80 / 75 / 50 for default portfolio, or dynamic top 3 cost ratios on uploaded data)
  let expenseMeters: ExpenseMeterItem[] = [];
  if (hasExactPortfolio) {
    const sum = (k: string) => sample.reduce((s, r) => s + (toNum(r[k]) ?? 0), 0);
    const cloudSpend = sum('cloud_ops_spend');
    const cloudBudget = Math.max(1, sum('cloud_ops_budget'));
    const contractSpend = sum('vendor_contracts_spend');
    const contractBudget = Math.max(1, sum('vendor_contracts_budget'));
    const rdSpend = sum('rd_allocation_spend');
    const rdBudget = Math.max(1, sum('rd_allocation_budget'));
    expenseMeters = [
      { id: 'cloud', label: 'Cloud Ops', pct: Math.round((cloudSpend / cloudBudget) * 100), spend: Math.round(cloudSpend), budget: Math.round(cloudBudget), color: CHART_PALETTE.blue },
      { id: 'contracts', label: 'Contracts', pct: Math.round((contractSpend / contractBudget) * 100), spend: Math.round(contractSpend), budget: Math.round(contractBudget), color: CHART_PALETTE.teal },
      { id: 'rd', label: 'R&D Pool', pct: Math.round((rdSpend / rdBudget) * 100), spend: Math.round(rdSpend), budget: Math.round(rdBudget), color: CHART_PALETTE.orange },
    ];
  } else {
    const top3 = catEntries.slice(0, 3);
    const maxExp = Math.max(1, ...top3.map(([, v]) => Math.abs(v.expense)));
    const colors = [CHART_PALETTE.blue, CHART_PALETTE.teal, CHART_PALETTE.orange];
    expenseMeters = top3.map(([label, v], i) => {
      const ratio = Math.round((Math.abs(v.expense) / maxExp) * 85);
      return {
        id: `exp_${i}`,
        label: label.slice(0, 12),
        pct: Math.max(5, Math.min(100, ratio)),
        spend: Math.round(v.expense),
        budget: Math.round(maxExp),
        color: colors[i % colors.length],
      };
    });
  }

  // 4. Most viewed item ranked list (driven by deterministic MCDA ranking if available)
  let mostViewed: RankedListItem[] = [];
  if (scoreResult && scoreResult.ranking.length > 0) {
    mostViewed = scoreResult.ranking.slice(0, 5).map((row) => {
      const cat = catMap.get(row.alternative);
      return {
        rank: row.rank,
        label: row.alternative,
        subtitle: `Score ${row.activeScore.toFixed(3)} · P(#1) ${row.rank1ProbabilityPct.toFixed(1)}%`,
        value: cat ? Math.round(cat.income) : row.rowCount,
        formattedValue: cat ? formatCompactCurrency(cat.income) : `${row.rowCount} rows`,
        score: row.activeScore,
      };
    });
  } else {
    mostViewed = catEntries.slice(0, 5).map(([label, v], i) => ({
      rank: i + 1,
      label,
      subtitle: `${v.count} records · ${formatCompactCurrency(v.income - v.expense)} net`,
      value: Math.round(v.income),
      formattedValue: formatCompactCurrency(v.income),
      score: null,
    }));
  }

  // 5. Ledger history entries for Balance "See history" drawer
  let runBal = hasExactPortfolio ? 1420000 : 0;
  const ledger: LedgerEntry[] = periodSeries.map((p, idx) => {
    const net = p.income - p.expense;
    runBal += net;
    return {
      id: `LDG-${idx + 1}`,
      date: p.label,
      description: `Period ${p.label} net settlement (${formatCompactCurrency(p.income)} in / ${formatCompactCurrency(p.expense)} out)`,
      category: net >= 0 ? 'Operating Surplus' : 'Operating Deficit',
      type: (net >= 0 ? 'credit' : 'debit') as 'credit' | 'debit',
      amount: Math.abs(net),
      runningBalance: runBal,
    };
  }).reverse();

  // 6. Scatter plot + OLS trendline
  const scatterPts: ScatterPoint[] = [];
  const scatterStep = Math.max(1, Math.floor(sample.length / 48));
  for (let i = 0; i < sample.length; i += scatterStep) {
    const r = sample[i];
    const x = toNum(r[cols.expenseCol]) ?? 0;
    const y = toNum(r[cols.incomeCol]) ?? 0;
    const sz = Math.max(1, toNum(r['volume']) ?? Math.abs(y) * 0.01);
    scatterPts.push({
      x,
      y,
      size: sz,
      label: String(r[cols.categoryCol] ?? `Row ${i + 1}`),
      group: String(r['region'] ?? r[cols.periodCol] ?? ''),
    });
  }
  const ols = computeOLS(scatterPts);

  // 7. Stacked horizontal bar (segment/region or income/expense/net)
  const stackedRows = catEntries.slice(0, 6).map(([label, v]) => ({
    label,
    values: [
      Math.max(0, Math.round(v.expense * 0.55)),
      Math.max(0, Math.round(v.expense * 0.45)),
      Math.max(0, Math.round(Math.max(0, v.income - v.expense))),
    ],
  }));

  // 8. Multi-series line (Income vs Expense vs Target)
  const multiLineLabels = periodSeries.map((p) => p.label);

  // 9. Venn 3-segment quantitative overlap
  let venn: VennCounts;
  if (cols.keys.includes('seg_cloud') && cols.keys.includes('seg_security') && cols.keys.includes('seg_analytics')) {
    // Count distinct entities per overlap region
    const seen = new Set<string>();
    const counts = { onlyA: 0, onlyB: 0, onlyC: 0, ab: 0, ac: 0, bc: 0, abc: 0 };
    for (const r of sample) {
      const id = String(r[cols.categoryCol] ?? '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const a = isBoolTrue(r['seg_cloud']);
      const b = isBoolTrue(r['seg_security']);
      const c = isBoolTrue(r['seg_analytics']);
      if (a && b && c) counts.abc++;
      else if (a && b) counts.ab++;
      else if (a && c) counts.ac++;
      else if (b && c) counts.bc++;
      else if (a) counts.onlyA++;
      else if (b) counts.onlyB++;
      else if (c) counts.onlyC++;
    }
    venn = {
      labelA: 'Cloud',
      labelB: 'Security',
      labelC: 'Analytics',
      ...counts,
      totalA: counts.onlyA + counts.ab + counts.ac + counts.abc,
      totalB: counts.onlyB + counts.ab + counts.bc + counts.abc,
      totalC: counts.onlyC + counts.ac + counts.bc + counts.abc,
    };
  } else {
    // Quantile-based quantitative overlap across 3 top numeric criteria
    const medInc = totalIncome / Math.max(1, sample.length);
    const medExp = totalExpense / Math.max(1, sample.length);
    const medSec = sample.reduce((s, r) => s + (toNum(r[cols.secondaryCol]) ?? 0), 0) / Math.max(1, sample.length);
    const counts = { onlyA: 0, onlyB: 0, onlyC: 0, ab: 0, ac: 0, bc: 0, abc: 0 };
    for (const r of sample) {
      const a = (toNum(r[cols.incomeCol]) ?? 0) >= medInc;
      const b = (toNum(r[cols.expenseCol]) ?? 0) <= medExp;
      const c = (toNum(r[cols.secondaryCol]) ?? 0) >= medSec;
      if (a && b && c) counts.abc++;
      else if (a && b) counts.ab++;
      else if (a && c) counts.ac++;
      else if (b && c) counts.bc++;
      else if (a) counts.onlyA++;
      else if (b) counts.onlyB++;
      else if (c) counts.onlyC++;
    }
    venn = {
      labelA: cols.incomeCol.slice(0, 10) || 'Metric A',
      labelB: 'Low Cost',
      labelC: cols.secondaryCol.slice(0, 10) || 'Metric C',
      ...counts,
      totalA: counts.onlyA + counts.ab + counts.ac + counts.abc,
      totalB: counts.onlyB + counts.ab + counts.bc + counts.abc,
      totalC: counts.onlyC + counts.ac + counts.bc + counts.abc,
    };
  }

  // 10. Pyramid (priority tier spend/volume hierarchy)
  const tierCol = cols.keys.includes('priority_tier') ? 'priority_tier' : cols.categoryCol;
  const tierMap = new Map<string, number>();
  for (const r of sample) {
    const t = String(r[tierCol] ?? 'Standard').slice(0, 18);
    tierMap.set(t, (tierMap.get(t) ?? 0) + Math.max(0, toNum(r[cols.incomeCol]) ?? 1));
  }
  const tierEntries = Array.from(tierMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tierSum = Math.max(1, tierEntries.reduce((s, [, v]) => s + v, 0));
  const pyramid = tierEntries.map(([label, value], i) => ({
    label,
    value: Math.round(value),
    pct: Math.round((value / tierSum) * 100),
    color: [CHART_PALETTE.navy, CHART_PALETTE.blue, CHART_PALETTE.teal, CHART_PALETTE.gray][i % 4],
  }));

  // 11. Pie & Donut slices
  const pieEntries = catEntries.slice(0, 5);
  const pieSum = Math.max(1, pieEntries.reduce((s, [, v]) => s + Math.max(0, v.income), 0));
  const pieSlices = pieEntries.map(([label, v], i) => ({
    label,
    value: Math.round(Math.max(0, v.income)),
    color: CHART_SERIES_COLORS[i % CHART_SERIES_COLORS.length],
  }));
  const donutSlices = pieEntries.map(([label, v], i) => ({
    label,
    value: Math.round(Math.max(0, v.expense)),
    color: [CHART_PALETTE.blue, CHART_PALETTE.teal, CHART_PALETTE.navy, CHART_PALETTE.orange, CHART_PALETTE.amber][i % 5],
    pct: Math.round((Math.max(0, v.income) / pieSum) * 100),
  }));
  const donutTotal = donutSlices.reduce((s, d) => s + d.value, 0);

  // 12. Radar (normalized 0..100 multi-criterion comparison of top 3 alternatives)
  const top3Cats = catEntries.slice(0, 3);
  const maxInc = Math.max(1, ...catEntries.map(([, v]) => v.income));
  const maxCost = Math.max(1, ...catEntries.map(([, v]) => v.expense));
  const radarAxes = ['Revenue', 'Cost Eff.', 'SLA', 'Reliability', 'Low Risk'];
  const radarSeries: RadarSeries[] = top3Cats.map(([label, v], i) => {
    const avgRisk = v.riskSum / Math.max(1, v.count);
    const avgSla = v.slaSum / Math.max(1, v.count);
    const avgRel = v.relSum / Math.max(1, v.count);
    return {
      name: label,
      color: [CHART_PALETTE.blue, CHART_PALETTE.teal, CHART_PALETTE.orange][i % 3],
      values: [
        Math.round((v.income / maxInc) * 100),
        Math.round(Math.max(15, 100 - (v.expense / maxCost) * 75)),
        Math.round(Math.min(100, Math.max(20, avgSla))),
        Math.round(Math.min(100, Math.max(20, avgRel))),
        Math.round(Math.min(100, Math.max(15, 100 - avgRisk))),
      ],
    };
  });

  // 13. Bubbles
  const bubbles = catEntries.map(([label, v], i) => ({
    x: Math.round(v.riskSum / Math.max(1, v.count)),
    y: Math.round((v.income - v.expense) / 1000),
    rValue: Math.max(1, Math.round(v.income / 1000)),
    label,
    color: CHART_SERIES_COLORS[i % CHART_SERIES_COLORS.length],
  }));

  return {
    sourceColumns: {
      periodCol: cols.periodCol || 'period',
      categoryCol: cols.categoryCol || 'category',
      incomeCol: cols.incomeCol || 'income',
      expenseCol: cols.expenseCol || 'expense',
      secondaryCol: cols.secondaryCol || 'sla_pct',
      riskCol: cols.riskCol || 'risk_score',
      slaCol: cols.slaCol || 'sla_pct',
    },
    totals: {
      income: totalIncome,
      expense: totalExpense,
      balance,
      growthLatestPct,
      growthAvgPct,
      rowCount: records.length,
    },
    periodSeries,
    expenseMeters,
    mostViewed,
    ledger,
    verticalBars: catEntries.slice(0, 6).map(([label, v], i) => ({
      label: label.length > 10 ? label.slice(0, 10) : label,
      value: Math.round(v.income),
      color: CHART_SERIES_COLORS[i % CHART_SERIES_COLORS.length],
    })),
    scatter: {
      xLabel: cols.expenseCol || 'Expense',
      yLabel: cols.incomeCol || 'Income',
      points: scatterPts,
      slope: ols.slope,
      intercept: ols.intercept,
      r2: ols.r2,
    },
    stackedHorizontal: {
      categories: stackedRows.map((r) => r.label),
      keys: [
        { key: 'direct', label: 'Direct Ops', color: CHART_PALETTE.navy },
        { key: 'vendor', label: 'Contracts', color: CHART_PALETTE.blue },
        { key: 'margin', label: 'Net Margin', color: CHART_PALETTE.teal },
      ],
      rows: stackedRows,
    },
    multiLine: {
      labels: multiLineLabels,
      series: [
        { label: 'Income', color: CHART_PALETTE.blue, values: periodSeries.map((p) => p.income) },
        { label: 'Expense', color: CHART_PALETTE.orange, values: periodSeries.map((p) => p.expense) },
        { label: 'Target', color: CHART_PALETTE.teal, values: periodSeries.map((p) => p.target) },
      ],
    },
    areaSeries: {
      labels: multiLineLabels,
      values: periodSeries.map((p) => p.net),
      label: 'Net Cash Flow',
    },
    bubbles: {
      xLabel: 'Avg Risk Score',
      yLabel: 'Net Contribution ($K)',
      sizeLabel: 'Revenue ($K)',
      points: bubbles,
    },
    candles: periodSeries,
    comboBarLine: {
      labels: multiLineLabels,
      barLabel: 'Income',
      lineLabel: 'Growth %',
      bars: periodSeries.map((p) => p.income),
      line: periodSeries.map((p) => p.growthPct),
    },
    groupedBars: {
      categories: catEntries.slice(0, 5).map(([label]) => label.slice(0, 10)),
      series: [
        { label: 'Revenue', color: CHART_PALETTE.blue, values: catEntries.slice(0, 5).map(([, v]) => Math.round(v.income)) },
        { label: 'Cost', color: CHART_PALETTE.navy, values: catEntries.slice(0, 5).map(([, v]) => Math.round(v.expense)) },
        { label: 'Net', color: CHART_PALETTE.teal, values: catEntries.slice(0, 5).map(([, v]) => Math.round(Math.max(0, v.income - v.expense))) },
      ],
    },
    pieSlices,
    donutSlices,
    donutTotal,
    venn,
    pyramid,
    radar: {
      axes: radarAxes,
      series: radarSeries,
    },
  };
}
