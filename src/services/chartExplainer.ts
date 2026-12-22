import type {
  CompactDatasetProfile,
  ConfidenceBreakdown,
  DeterministicScoreResult,
} from '../types/decisionPipeline.ts';
import type { DashboardChartData } from './dashboardChartData.ts';

export interface ChartInsightStat {
  label: string;
  value: string;
}

export interface ChartExplanation {
  chartId: string;
  chartTitle: string;
  subtitle: string;
  chartKindLabel: string;
  whatItShows: string;
  howToRead: string;
  keyNumbers: ChartInsightStat[];
  decisionTakeaway: string;
  nextSteps: string[];
  advisorPrompt: string;
}

const UPPERCASE_WORDS = new Set(['SLA', 'ROI', 'KPI', 'MCDA', 'USD', 'OHLC', 'TV', 'POS']);

export function humanizeLabel(raw: string | undefined | null): string {
  if (!raw) return 'metric';
  let text = String(raw).trim();
  if (!text) return 'metric';
  // Split camelCase and snake_case / kebab-case boundaries
  text = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = text.split(' ').map((w) => {
    const low = w.toLowerCase();
    if (low === 'pct') return '%';
    if (low === 'col') return '';
    if (low === 'num') return 'number';
    if (low === 'avg') return 'average';
    if (low === 'rev') return 'revenue';
    if (low === 'amt') return 'amount';
    if (low === 'qty') return 'quantity';
    const up = w.toUpperCase();
    if (UPPERCASE_WORDS.has(up)) return up;
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).filter(Boolean);

  return words.join(' ').replace(/\s+%/g, ' %');
}

export function sanitizePlainEnglish(text: string): string {
  return text
    .replace(/\bOLS\s*R²/gi, 'trend fit')
    .replace(/\bOLS\b/gi, 'linear trend')
    .replace(/\bR²/g, 'trend fit')
    .replace(/\bIQR\b/g, 'typical middle range')
    .replace(/\bMAD\b/g, 'typical variation')
    .replace(/\bskew(?:ness)?\b/gi, 'one-sided spread')
    .replace(/\b([a-z]{2,})_([a-z0-9_]+)\b/g, (_, a, b) => humanizeLabel(`${a}_${b}`))
    .replace(/\s+/g, ' ')
    .trim();
}

function fmtMoney(v: number): string {
  if (!Number.isFinite(v)) return '$0';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

function fmtCompact(v: number): string {
  if (!Number.isFinite(v)) return '0';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  if (abs < 10 && abs !== Math.round(abs)) return `${sign}${abs.toFixed(1)}`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

function fmtPct(v: number, signed = false): string {
  if (!Number.isFinite(v)) return '0%';
  const rounded = Math.round(v * 10) / 10;
  return `${signed && rounded > 0 ? '+' : ''}${rounded}%`;
}

function findPeakAndTrough<T>(items: T[], getVal: (item: T) => number) {
  if (items.length === 0) return { peak: null as T | null, trough: null as T | null };
  let peak = items[0];
  let trough = items[0];
  for (const item of items) {
    if (getVal(item) > getVal(peak)) peak = item;
    if (getVal(item) < getVal(trough)) trough = item;
  }
  return { peak, trough };
}

function computeAvgAndStd(nums: number[]): { mean: number; std: number } {
  if (nums.length === 0) return { mean: 0, std: 0 };
  const mean = nums.reduce((s, n) => s + n, 0) / nums.length;
  const variance = nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length;
  return { mean, std: Math.sqrt(variance) };
}

function buildContextSuffix(
  scoreResult: DeterministicScoreResult | null,
  confidence: ConfidenceBreakdown | null
): string {
  const winner = scoreResult?.winner?.alternative;
  const confPct = confidence?.overallPct;
  if (winner && confPct != null) {
    return `Your current leading choice is ${winner} at ${confPct}% overall confidence.`;
  }
  if (winner) {
    return `Your current leading choice is ${winner}.`;
  }
  return '';
}

export function explainChart(args: {
  chartId: string;
  chartTitle?: string;
  subtitle?: string;
  data: DashboardChartData;
  profile?: CompactDatasetProfile | null;
  scoreResult?: DeterministicScoreResult | null;
  confidence?: ConfidenceBreakdown | null;
}): ChartExplanation {
  const { chartId, data, profile = null, scoreResult = null, confidence = null } = args;
  const colIncome = humanizeLabel(data.sourceColumns.incomeCol);
  const colExpense = humanizeLabel(data.sourceColumns.expenseCol);
  const colPeriod = humanizeLabel(data.sourceColumns.periodCol);
  const colCategory = humanizeLabel(data.sourceColumns.categoryCol);
  const colSecondary = humanizeLabel(data.sourceColumns.secondaryCol);
  const colRisk = humanizeLabel(data.sourceColumns.riskCol);
  const ctxLine = buildContextSuffix(scoreResult, confidence);
  const flaggedCol = profile?.columns?.find((c) => c.iqrOutlierCount > 0 || c.nullRatePct >= 10);
  const dataCheckNote = flaggedCol
    ? `${humanizeLabel(flaggedCol.name)} has ${
        flaggedCol.iqrOutlierCount > 0
          ? `${flaggedCol.iqrOutlierCount} extreme value(s)`
          : `${Math.round(flaggedCol.nullRatePct)}% missing entries`
      } worth reviewing.`
    : profile && profile.totalAnomalyCandidates > 0
    ? `${profile.totalAnomalyCandidates} unusual record(s) were flagged for review.`
    : '';
  const datasetTag = profile?.datasetName || 'the active dataset';

  let result: ChartExplanation;

  switch (chartId) {
    case 'top_income': {
      const pts = data.periodSeries;
      const { peak, trough } = findPeakAndTrough(pts, (p) => p.income);
      const first = pts[0];
      const last = pts[pts.length - 1];
      const changePct =
        first && last && first.income > 0 ? ((last.income - first.income) / first.income) * 100 : 0;
      const { mean, std } = computeAvgAndStd(pts.map((p) => p.income));
      const spikeLabel =
        peak && std > 0 && peak.income > mean + std * 1.4
          ? `${peak.label} (${fmtMoney(peak.income)})`
          : peak
          ? `${peak.label} (steady peak)`
          : 'None';

      result = {
        chartId,
        chartTitle: args.chartTitle || 'Income Trend',
        subtitle: args.subtitle || `${colIncome} across ${pts.length} periods`,
        chartKindLabel: 'Area Line Chart',
        whatItShows: `This chart tracks total ${colIncome} across ${pts.length} consecutive ${colPeriod.toLowerCase()} periods in ${datasetTag}, totaling ${fmtMoney(data.totals.income)}.`,
        howToRead:
          'Read left to right across time. Higher points along the blue line mean stronger inflows during that period, while the shaded area underneath helps you see the overall volume held over time.',
        keyNumbers: [
          { label: 'Highest Period', value: peak ? `${peak.label} (${fmtMoney(peak.income)})` : 'N/A' },
          { label: 'Lowest Period', value: trough ? `${trough.label} (${fmtMoney(trough.income)})` : 'N/A' },
          { label: 'Start-to-End Shift', value: fmtPct(changePct, true) },
          { label: 'Standout Peak', value: spikeLabel },
        ],
        decisionTakeaway: `${
          changePct >= 5
            ? `${colIncome} finishes ${fmtPct(changePct, true)} higher than where it started, showing healthy upward momentum.`
            : changePct <= -5
            ? `${colIncome} finishes ${fmtPct(changePct, true)} below its starting period, signaling cooling inflow momentum.`
            : `${colIncome} remains relatively steady from start to finish (${fmtPct(changePct, true)}).`
        } ${ctxLine}`.trim(),
        nextSteps: [
          peak && trough
            ? `Review what drove ${peak.label}'s high (${fmtMoney(peak.income)}) versus ${trough.label}'s dip (${fmtMoney(trough.income)}) before locking future budgets.`
            : 'Verify seasonal drivers across the earliest and latest periods.',
          `Confirm that your chosen strategy (${scoreResult?.winner?.alternative || 'leading option'}) can absorb dips down to ${trough ? fmtMoney(trough.income) : 'historical lows'}.`,
        ],
        advisorPrompt: `Explain what the Income Trend chart means for my decision: total ${colIncome} is ${fmtMoney(data.totals.income)}, highest in ${peak?.label ?? 'peak'} (${peak ? fmtMoney(peak.income) : 'N/A'}) and lowest in ${trough?.label ?? 'trough'} (${trough ? fmtMoney(trough.income) : 'N/A'}), with a ${fmtPct(changePct, true)} shift.`,
      };
      break;
    }

    case 'top_growth': {
      const pts = data.periodSeries;
      const { peak, trough } = findPeakAndTrough(pts, (p) => p.growthPct);
      const positives = pts.filter((p) => p.growthPct >= 0).length;
      const negatives = pts.length - positives;

      result = {
        chartId,
        chartTitle: args.chartTitle || 'Period Growth',
        subtitle: args.subtitle || `Average period change ${fmtPct(data.totals.growthAvgPct, true)}`,
        chartKindLabel: 'Positive / Negative Bar Chart',
        whatItShows: `This chart shows how much ${colIncome} sped up or slowed down from one period to the next across ${pts.length} intervals.`,
        howToRead:
          'Blue bars pointing up show periods that grew compared to the prior period. Orange bars pointing down show periods that contracted below the zero baseline.',
        keyNumbers: [
          { label: 'Average Period Change', value: fmtPct(data.totals.growthAvgPct, true) },
          { label: 'Latest Period', value: fmtPct(data.totals.growthLatestPct, true) },
          { label: 'Best Gain / Worst Drop', value: peak && trough ? `${fmtPct(peak.growthPct, true)} / ${fmtPct(trough.growthPct, true)}` : 'N/A' },
          { label: 'Up vs Down Periods', value: `${positives} up · ${negatives} down` },
        ],
        decisionTakeaway: `${
          negatives > positives
            ? `More than half of periods (${negatives} of ${pts.length}) posted negative swings, so growth timing is volatile.`
            : `Growth stayed positive in ${positives} of ${pts.length} periods, averaging ${fmtPct(data.totals.growthAvgPct, true)} per period.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          trough && trough.growthPct < 0
            ? `Check ${trough.label} (${fmtPct(trough.growthPct, true)}) for one-off disruptions or pricing changes.`
            : 'Keep pacing expansion in line with your positive growth baseline.',
          'Prefer resilient options over aggressive bets if swings between best and worst periods exceed 15 percentage points.',
        ],
        advisorPrompt: `Advise on the Growth chart: average period growth is ${fmtPct(data.totals.growthAvgPct, true)}, latest is ${fmtPct(data.totals.growthLatestPct, true)}, best was ${peak?.label ?? ''} (${peak ? fmtPct(peak.growthPct, true) : ''}) and worst was ${trough?.label ?? ''} (${trough ? fmtPct(trough.growthPct, true) : ''}).`,
      };
      break;
    }

    case 'top_expense': {
      const meters = data.expenseMeters.slice(0, 3);
      const { peak, trough } = findPeakAndTrough(meters, (m) => m.pct);
      const totalSpend = meters.reduce((s, m) => s + m.spend, 0);
      const totalBudget = meters.reduce((s, m) => s + m.budget, 0);
      const overallPct = totalBudget > 0 ? (totalSpend / totalBudget) * 100 : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || 'Expense Budget Utilization',
        subtitle: args.subtitle || 'Top 3 operating budget ratios',
        chartKindLabel: 'Circular Progress Rings',
        whatItShows: `These three rings compare actual ${colExpense} spent against allocated budget across your three largest categories (${meters.map((m) => m.label).join(', ')}).`,
        howToRead:
          'Each ring represents 0% to 100% of a category budget. A fuller colored arc means that category has used most of its planned budget, leaving less headroom.',
        keyNumbers: [
          { label: 'Highest Usage', value: peak ? `${peak.label} (${peak.pct}%)` : 'N/A' },
          { label: 'Most Headroom', value: trough ? `${trough.label} (${trough.pct}%)` : 'N/A' },
          { label: 'Combined Spend / Budget', value: `${fmtMoney(totalSpend)} / ${fmtMoney(totalBudget)}` },
          { label: 'Overall Utilization', value: fmtPct(overallPct) },
        ],
        decisionTakeaway: `${
          peak && peak.pct >= 80
            ? `${peak.label} is running tight at ${peak.pct}% utilization (${fmtMoney(peak.spend)} of ${fmtMoney(peak.budget)}), leaving narrow margin before overspend.`
            : `All top three cost areas remain comfortably under 80% utilization.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          peak && trough
            ? `Consider shifting unused headroom from ${trough.label} (${trough.pct}%) if ${peak.label} (${peak.pct}%) needs buffer.`
            : 'Audit category spending caps before approving new spend.',
          `Verify cost assumptions for ${scoreResult?.winner?.alternative || 'the top choice'} against remaining budget headroom.`,
        ],
        advisorPrompt: `Review the Expense Utilization rings: ${meters.map((m) => `${m.label} is at ${m.pct}% (${fmtMoney(m.spend)} of ${fmtMoney(m.budget)})`).join('; ')}. What budget adjustment should I make?`,
      };
      break;
    }

    case 'c01_vertical_bar': {
      const items = data.verticalBars;
      const { peak, trough } = findPeakAndTrough(items, (d) => d.value);
      const total = items.reduce((s, d) => s + d.value, 0);
      const topShare = peak && total > 0 ? (peak.value / total) * 100 : 0;
      const ratio = peak && trough && trough.value > 0 ? peak.value / trough.value : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || '1. Vertical Bar',
        subtitle: args.subtitle || `${colIncome} by ${colCategory.toLowerCase()}`,
        chartKindLabel: 'Vertical Bar Chart',
        whatItShows: `This chart ranks each ${colCategory.toLowerCase()} side by side by its total ${colIncome} contribution in ${datasetTag}.`,
        howToRead:
          'Taller bars indicate larger dollar contributions. Comparing bar heights from left to right shows quickly whether results are evenly balanced or dominated by one or two leaders.',
        keyNumbers: [
          { label: 'Top Performer', value: peak ? `${peak.label} (${fmtMoney(peak.value)})` : 'N/A' },
          { label: 'Smallest Contributor', value: trough ? `${trough.label} (${fmtMoney(trough.value)})` : 'N/A' },
          { label: 'Leader Share of Total', value: fmtPct(topShare) },
          { label: 'Top-to-Bottom Gap', value: ratio > 0 ? `${ratio.toFixed(1)}×` : 'N/A' },
        ],
        decisionTakeaway: `${
          topShare >= 40
            ? `${peak?.label} generates ${fmtPct(topShare)} of plotted ${colIncome} alone, creating heavy reliance on one category.`
            : `${colIncome} is spread well across ${items.length} categories, with ${peak?.label} leading at ${fmtPct(topShare)}.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          topShare >= 35 && peak
            ? `Protect service reliability for ${peak.label} first, and build a backup growth plan so one segment slowdown won't hurt total results.`
            : `Compare whether high-volume ${peak?.label ?? 'leaders'} also deliver strong margins in the Grouped Bar chart.`,
          trough
            ? `Evaluate whether ${trough.label} (${fmtMoney(trough.value)}) should be scaled up or consolidated.`
            : 'Focus capital on the top two performers.',
        ],
        advisorPrompt: `Based on the Vertical Bar chart for ${colIncome}, ${peak?.label} leads with ${peak ? fmtMoney(peak.value) : ''} (${fmtPct(topShare)} share) while ${trough?.label} is lowest at ${trough ? fmtMoney(trough.value) : ''}. Should we concentrate or diversify?`,
      };
      break;
    }

    case 'c02_scatter_ols': {
      const { points, slope, r2, xLabel, yLabel } = data.scatter;
      const cleanX = humanizeLabel(xLabel);
      const cleanY = humanizeLabel(yLabel);
      const fitPct = Math.round(Math.max(0, Math.min(1, r2)) * 100);
      const direction = slope > 0.02 ? 'rises together' : slope < -0.02 ? 'moves in opposite directions' : 'shows almost no straight-line link';
      const { peak: highestY, trough: lowestY } = findPeakAndTrough(points, (p) => p.y);
      const fitStrength = fitPct >= 65 ? 'strong' : fitPct >= 35 ? 'moderate' : 'weak';

      result = {
        chartId,
        chartTitle: args.chartTitle || '2. Scatter + Trend Line',
        subtitle: args.subtitle || `${cleanX} vs ${cleanY}`,
        chartKindLabel: 'Scatter Plot with Trend Line',
        whatItShows: `Each blue dot is one record showing how ${cleanX} (left-to-right) pairs with ${cleanY} (bottom-to-top) across ${points.length} plotted points.`,
        howToRead:
          'Follow the dashed orange trend line. An upward slope means higher input generally comes with higher output. Dots tightly hugging the line indicate a consistent pattern; widely scattered dots mean other factors also matter.',
        keyNumbers: [
          { label: 'Pattern Direction', value: slope > 0.02 ? 'Upward link' : slope < -0.02 ? 'Downward link' : 'Flat / weak link' },
          { label: 'Relationship Strength', value: `${fitPct}% fit (${fitStrength})` },
          { label: 'Highest Outcome Dot', value: highestY ? `${highestY.label} (${fmtCompact(highestY.y)})` : 'N/A' },
          { label: 'Lowest Outcome Dot', value: lowestY ? `${lowestY.label} (${fmtCompact(lowestY.y)})` : 'N/A' },
        ],
        decisionTakeaway: `${cleanX} and ${cleanY} ${direction} with a ${fitStrength} link (${fitPct}% of variation explained). ${
          fitPct < 35
            ? 'Because dots scatter widely around the trend line, spending more alone does not guarantee higher returns.'
            : 'Because dots track close to the trend line, adjusting one reliably moves the other.'
        } ${ctxLine}`.trim(),
        nextSteps: [
          highestY
            ? `Inspect ${highestY.label} (${fmtCompact(highestY.y)} on ${cleanY}) to see why it outperforms the average line.`
            : 'Inspect dots sitting well above the trend line for best practices.',
          fitPct < 40
            ? 'Avoid assuming linear payback—check efficiency and risk factors before increasing budget.'
            : 'Use this relationship to forecast expected gains when adjusting budget levels.',
        ],
        advisorPrompt: `Interpret the Scatter + Trend Line chart (${cleanX} vs ${cleanY}): the trend shows a ${fitStrength} ${slope >= 0 ? 'upward' : 'downward'} pattern (${fitPct}% fit), with ${highestY?.label ?? 'top dot'} reaching ${highestY ? fmtCompact(highestY.y) : ''}. What does this mean for our next move?`,
      };
      break;
    }

    case 'c03_stacked_hbar': {
      const { rows, keys } = data.stackedHorizontal;
      const totals = rows.map((r) => ({ label: r.label, total: r.values.reduce((s, v) => s + v, 0), values: r.values }));
      const { peak, trough } = findPeakAndTrough(totals, (r) => r.total);
      const netIdx = keys.length - 1;
      const { peak: bestNet } = findPeakAndTrough(totals, (r) => r.values[netIdx] ?? 0);

      result = {
        chartId,
        chartTitle: args.chartTitle || '3. Horizontal Stacked Bar',
        subtitle: args.subtitle || `${keys.map((k) => k.label).join(', ')} by ${colCategory.toLowerCase()}`,
        chartKindLabel: 'Horizontal Stacked Bar Chart',
        whatItShows: `Each horizontal bar breaks down a ${colCategory.toLowerCase()}'s total activity into ${keys.map((k) => k.label).join(', ')}, showing both overall scale and what stays as net margin.`,
        howToRead:
          'Longer full bars mean larger total activity. Look at the colored segments inside each bar to see how much goes to costs versus how much remains as net margin on the right.',
        keyNumbers: [
          { label: 'Largest Overall Bar', value: peak ? `${peak.label} (${fmtMoney(peak.total)})` : 'N/A' },
          { label: 'Best Net Segment', value: bestNet ? `${bestNet.label} (${fmtMoney(bestNet.values[netIdx] ?? 0)})` : 'N/A' },
          { label: 'Smallest Overall Bar', value: trough ? `${trough.label} (${fmtMoney(trough.total)})` : 'N/A' },
          { label: 'Segments Compared', value: `${keys.length} layers · ${rows.length} groups` },
        ],
        decisionTakeaway: `${
          peak && bestNet && peak.label !== bestNet.label
            ? `${peak.label} has the largest overall volume (${fmtMoney(peak.total)}), but ${bestNet.label} keeps the strongest net contribution (${fmtMoney(bestNet.values[netIdx] ?? 0)}).`
            : `${peak?.label ?? 'The top group'} leads both overall activity (${peak ? fmtMoney(peak.total) : ''}) and net contribution.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          peak && bestNet && peak.label !== bestNet.label
            ? `Prioritize ${bestNet.label} for profit efficiency while trimming cost layers inside ${peak.label}.`
            : `Audit direct operations and contractor cost slices in ${peak?.label ?? 'top rows'} for savings.`,
          'Target expansion toward groups with the widest teal net margin band rather than just total size.',
        ],
        advisorPrompt: `Analyze the Horizontal Stacked Bar chart: largest total is ${peak?.label ?? ''} (${peak ? fmtMoney(peak.total) : ''}) and strongest net margin segment is ${bestNet?.label ?? ''} (${bestNet ? fmtMoney(bestNet.values[netIdx] ?? 0) : ''}). How should we allocate resources?`,
      };
      break;
    }

    case 'c04_multi_line': {
      const { labels, series } = data.multiLine;
      const sIncome = series[0];
      const sExpense = series[1];
      const sTarget = series[2];
      const lastIdx = Math.max(0, labels.length - 1);
      const latestIncome = sIncome?.values[lastIdx] ?? 0;
      const latestExpense = sExpense?.values[lastIdx] ?? 0;
      const latestTarget = sTarget?.values[lastIdx] ?? 0;
      const periodsBelowTarget = labels.filter((_, i) => (sIncome?.values[i] ?? 0) < (sTarget?.values[i] ?? 0)).length;
      const marginGap = latestIncome - latestExpense;

      result = {
        chartId,
        chartTitle: args.chartTitle || '4. Multi-Series Line',
        subtitle: args.subtitle || `${series.map((s) => s.label).join(', ')} over time`,
        chartKindLabel: 'Multi-Series Line Chart',
        whatItShows: `This chart compares ${series.map((s) => s.label).join(', ')} side by side across ${labels.length} periods so you can see whether income stays ahead of both costs and planned targets.`,
        howToRead:
          'Compare the height of the lines at each period. Healthy performance keeps the blue Income line comfortably above the orange Expense line and close to or above the teal Target line.',
        keyNumbers: [
          { label: `Latest ${sIncome?.label || 'Income'}`, value: fmtMoney(latestIncome) },
          { label: `Latest ${sExpense?.label || 'Expense'}`, value: fmtMoney(latestExpense) },
          { label: 'Latest Income–Cost Spread', value: fmtMoney(marginGap) },
          { label: 'Periods Below Target', value: `${periodsBelowTarget} of ${labels.length}` },
        ],
        decisionTakeaway: `${
          marginGap > 0
            ? `${sIncome?.label || 'Income'} finishes ${fmtMoney(marginGap)} above ${sExpense?.label || 'Expense'} in ${labels[lastIdx] || 'the latest period'}${
                periodsBelowTarget > 0 ? `, though ${periodsBelowTarget} period(s) fell short of target.` : ', meeting target consistency.'
              }`
            : `Expenses matched or exceeded income in ${labels[lastIdx] || 'the latest period'}, squeezing operating headroom.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          periodsBelowTarget > 0
            ? `Review the ${periodsBelowTarget} period(s) below target to separate temporary dips from recurring cost creep.`
            : 'Maintain current cost discipline while scaling volume.',
          `Check whether latest ${fmtMoney(latestIncome)} vs target ${fmtMoney(latestTarget)} warrants revising next quarter's forecast.`,
        ],
        advisorPrompt: `Review the Multi-Series Line chart: latest ${sIncome?.label || 'Income'} is ${fmtMoney(latestIncome)}, ${sExpense?.label || 'Expense'} is ${fmtMoney(latestExpense)}, ${periodsBelowTarget} of ${labels.length} periods missed target. What action should we take?`,
      };
      break;
    }

    case 'c05_area': {
      const { labels, values, label } = data.areaSeries;
      const pairs = labels.map((l, i) => ({ label: l, value: values[i] ?? 0 }));
      const { peak, trough } = findPeakAndTrough(pairs, (p) => p.value);
      const negativeCount = pairs.filter((p) => p.value < 0).length;
      const avgNet = pairs.length > 0 ? pairs.reduce((s, p) => s + p.value, 0) / pairs.length : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || '5. Area Chart',
        subtitle: args.subtitle || `${humanizeLabel(label)} trajectory`,
        chartKindLabel: 'Net Trajectory Area Chart',
        whatItShows: `This chart tracks net cash flow (${colIncome} minus ${colExpense}) across ${pairs.length} periods in ${datasetTag}.`,
        howToRead:
          'The teal line traces period-by-period net surplus. Peaks mark your strongest cash-generating periods, while dips near or below zero show cash tightening.',
        keyNumbers: [
          { label: 'Average Period Net', value: fmtMoney(avgNet) },
          { label: 'Best Cash Period', value: peak ? `${peak.label} (${fmtMoney(peak.value)})` : 'N/A' },
          { label: 'Tightest Cash Period', value: trough ? `${trough.label} (${fmtMoney(trough.value)})` : 'N/A' },
          { label: 'Negative Cash Periods', value: `${negativeCount} of ${pairs.length}` },
        ],
        decisionTakeaway: `${
          negativeCount === 0
            ? `Every plotted period stayed cash-flow positive, averaging ${fmtMoney(avgNet)} net per period.`
            : `${negativeCount} period(s) dipped negative, with the tightest cash flow in ${trough?.label} (${trough ? fmtMoney(trough.value) : ''}).`
        } ${ctxLine}`.trim(),
        nextSteps: [
          trough
            ? `Use ${trough.label}'s net cash level (${fmtMoney(trough.value)}) as your stress-test reserve floor.`
            : 'Maintain a working-capital cushion around the lowest period.',
          `Verify that ${scoreResult?.winner?.alternative || 'your selected option'} preserves positive net cash during slower periods.`,
        ],
        advisorPrompt: `What does the Net Cash Flow Area chart tell us? Average net flow is ${fmtMoney(avgNet)}, peak was ${peak?.label ?? ''} (${peak ? fmtMoney(peak.value) : ''}), lowest was ${trough?.label ?? ''} (${trough ? fmtMoney(trough.value) : ''}), with ${negativeCount} negative periods.`,
      };
      break;
    }

    case 'c06_bubble': {
      const { points, xLabel, yLabel, sizeLabel } = data.bubbles;
      const cleanX = humanizeLabel(xLabel);
      const cleanY = humanizeLabel(yLabel);
      const cleanSize = humanizeLabel(sizeLabel);
      const { peak: bestEfficiency } = findPeakAndTrough(points, (p) => p.y - p.x * 2);
      const { peak: highestRisk } = findPeakAndTrough(points, (p) => p.x);
      const { peak: highestNet } = findPeakAndTrough(points, (p) => p.y);

      result = {
        chartId,
        chartTitle: args.chartTitle || '6. Bubble Chart',
        subtitle: args.subtitle || `${cleanX} vs ${cleanY} (bubble size: ${cleanSize})`,
        chartKindLabel: 'Three-Variable Bubble Chart',
        whatItShows: `This chart maps every ${colCategory.toLowerCase()} across three dimensions at once: ${cleanX} (left-to-right), ${cleanY} (bottom-to-top), and ${cleanSize} (circle size).`,
        howToRead:
          'Look for bubbles near the top-left corner—they deliver high net return with lower risk. Bubbles toward the bottom-right carry higher risk for less net payoff, and larger circles have bigger revenue weight.',
        keyNumbers: [
          { label: 'Best Return-to-Risk', value: bestEfficiency ? `${bestEfficiency.label} (Net ${fmtCompact(bestEfficiency.y)}K, Risk ${bestEfficiency.x.toFixed(1)})` : 'N/A' },
          { label: 'Highest Net Payoff', value: highestNet ? `${highestNet.label} (${fmtCompact(highestNet.y)}K)` : 'N/A' },
          { label: 'Highest Risk Score', value: highestRisk ? `${highestRisk.label} (${highestRisk.x.toFixed(1)})` : 'N/A' },
          { label: 'Plotted Alternatives', value: `${points.length} bubbles` },
        ],
        decisionTakeaway: `${
          bestEfficiency
            ? `${bestEfficiency.label} sits in the most favorable risk-reward position (Net ${fmtCompact(bestEfficiency.y)}K at risk ${bestEfficiency.x.toFixed(1)}).`
            : 'Alternatives show varying trade-offs between net payoff and risk.'
        }${highestRisk && highestRisk.label !== bestEfficiency?.label ? ` Watch ${highestRisk.label}, which carries the highest risk exposure (${highestRisk.x.toFixed(1)}).` : ''} ${ctxLine}`.trim(),
        nextSteps: [
          bestEfficiency
            ? `Test giving extra weight to ${bestEfficiency.label} if safety and capital efficiency matter most.`
            : 'Focus on top-left bubbles with strong net return per unit of risk.',
          highestRisk
            ? `Require extra risk controls before committing additional budget to ${highestRisk.label}.`
            : 'Review risk thresholds across large bubbles.',
        ],
        advisorPrompt: `Evaluate the Bubble Chart (${cleanX} vs ${cleanY}, size ${cleanSize}): best risk-reward bubble is ${bestEfficiency?.label ?? ''} (net ${bestEfficiency ? fmtCompact(bestEfficiency.y) : ''}K, risk ${bestEfficiency?.x.toFixed(1) ?? ''}) and highest risk is ${highestRisk?.label ?? ''} (${highestRisk?.x.toFixed(1) ?? ''}). Which should we prioritize?`,
      };
      break;
    }

    case 'c07_candlestick': {
      const pts = data.candles;
      const gains = pts.filter((p) => p.close >= p.open).length;
      const pullbacks = pts.length - gains;
      const spreads = pts.map((p) => ({ label: p.label, range: p.high - p.low, pctSwing: p.open > 0 ? ((p.high - p.low) / p.open) * 100 : 0 }));
      const { peak: widest } = findPeakAndTrough(spreads, (s) => s.range);
      const avgRangePct = spreads.length > 0 ? spreads.reduce((s, x) => s + x.pctSwing, 0) / spreads.length : 0;
      const last = pts[pts.length - 1];

      result = {
        chartId,
        chartTitle: args.chartTitle || '7. Candlestick (OHLC)',
        subtitle: args.subtitle || 'Period operating range & swings',
        chartKindLabel: 'Period Range Candlestick Chart',
        whatItShows: `This chart shows how widely ${colIncome} fluctuated inside each period—capturing starting level, high peak, low dip, and closing finish.`,
        howToRead:
          'Teal bars show periods that finished higher than they started; orange bars show periods that slipped from open to close. The thin vertical lines show the full high-to-low swing inside that period.',
        keyNumbers: [
          { label: 'Up vs Pullback Periods', value: `${gains} up · ${pullbacks} down` },
          { label: 'Widest Swing Period', value: widest ? `${widest.label} (${fmtPct(widest.pctSwing)} span)` : 'N/A' },
          { label: 'Average Period Swing', value: fmtPct(avgRangePct) },
          { label: 'Latest Close', value: last ? `${last.label} (${fmtCompact(last.close)})` : 'N/A' },
        ],
        decisionTakeaway: `${
          pullbacks > gains
            ? `${pullbacks} of ${pts.length} periods closed lower than they opened, pointing to intra-period slippage.`
            : `${gains} of ${pts.length} periods closed higher than open, with average high-low swings of ${fmtPct(avgRangePct)}.`
        }${widest ? ` ${widest.label} experienced the largest intra-period volatility (${fmtPct(widest.pctSwing)}).` : ''} ${ctxLine}`.trim(),
        nextSteps: [
          widest
            ? `Inspect why ${widest.label} swung by ${fmtPct(widest.pctSwing)} inside a single period before setting tight forecasts.`
            : 'Factor high-low period spread into contingency planning.',
          `Build at least a ${Math.max(5, Math.round(avgRangePct / 2))}% cash buffer to handle routine intra-period swings.`,
        ],
        advisorPrompt: `Interpret the Candlestick volatility chart: ${gains} periods finished up and ${pullbacks} pulled back, average high-low swing is ${fmtPct(avgRangePct)}, widest swing was in ${widest?.label ?? ''} (${widest ? fmtPct(widest.pctSwing) : ''}). How risky is our timing?`,
      };
      break;
    }

    case 'c08_combo': {
      const { labels, bars, line, barLabel, lineLabel } = data.comboBarLine;
      const pairs = labels.map((l, i) => ({ label: l, bar: bars[i] ?? 0, line: line[i] ?? 0 }));
      const { peak: topVol } = findPeakAndTrough(pairs, (p) => p.bar);
      const { peak: topRate, trough: lowRate } = findPeakAndTrough(pairs, (p) => p.line);
      const latest = pairs[pairs.length - 1];

      result = {
        chartId,
        chartTitle: args.chartTitle || '8. Combo Bar + Line',
        subtitle: args.subtitle || `${humanizeLabel(barLabel)} & ${humanizeLabel(lineLabel)}`,
        chartKindLabel: 'Combined Bar and Line Chart',
        whatItShows: `This dual-scale chart pairs absolute ${humanizeLabel(barLabel)} volume (blue bars, left axis) with period ${humanizeLabel(lineLabel)} percentage change (dark navy line, right axis).`,
        howToRead:
          'Check blue bar height on the left scale for sheer dollar volume, and follow the navy line against the right scale to see whether growth speed is accelerating or slowing down.',
        keyNumbers: [
          { label: 'Highest Volume Period', value: topVol ? `${topVol.label} (${fmtMoney(topVol.bar)})` : 'N/A' },
          { label: 'Fastest Growth Rate', value: topRate ? `${topRate.label} (${fmtPct(topRate.line, true)})` : 'N/A' },
          { label: 'Sharpest Slowdown', value: lowRate ? `${lowRate.label} (${fmtPct(lowRate.line, true)})` : 'N/A' },
          { label: 'Latest Volume & Rate', value: latest ? `${fmtMoney(latest.bar)} (${fmtPct(latest.line, true)})` : 'N/A' },
        ],
        decisionTakeaway: `${
          latest && topVol && latest.bar >= topVol.bar * 0.85 && latest.line < 0
            ? `Volume remains high (${fmtMoney(latest.bar)}), yet the growth rate line turned negative (${fmtPct(latest.line, true)}), signaling maturing momentum.`
            : `Latest volume stands at ${latest ? fmtMoney(latest.bar) : 'N/A'} with growth running at ${latest ? fmtPct(latest.line, true) : 'N/A'}.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          'Watch for periods where bars stay tall while the growth line trends downward—that is an early warning of plateauing demand.',
          topRate && lowRate
            ? `Compare drivers from peak speed (${topRate.label}) against ${lowRate.label} to repeat what fueled growth.`
            : 'Align hiring and inventory with growth rate direction, not just past volume.',
        ],
        advisorPrompt: `Explain the Combo Bar + Line chart: top volume was ${topVol?.label ?? ''} (${topVol ? fmtMoney(topVol.bar) : ''}), fastest rate was ${topRate?.label ?? ''} (${topRate ? fmtPct(topRate.line, true) : ''}), and latest is ${latest ? fmtMoney(latest.bar) : ''} at ${latest ? fmtPct(latest.line, true) : ''}.`,
      };
      break;
    }

    case 'c09_grouped_bar': {
      const { categories, series } = data.groupedBars;
      const revSeries = series[0];
      const costSeries = series[1];
      const netSeries = series[2];
      const rows = categories.map((cat, i) => {
        const rev = revSeries?.values[i] ?? 0;
        const cost = costSeries?.values[i] ?? 0;
        const net = netSeries?.values[i] ?? 0;
        return { cat, rev, cost, net, marginPct: rev > 0 ? (net / rev) * 100 : 0 };
      });
      const { peak: bestMargin } = findPeakAndTrough(rows, (r) => r.marginPct);
      const { peak: bestNet, trough: worstNet } = findPeakAndTrough(rows, (r) => r.net);

      result = {
        chartId,
        chartTitle: args.chartTitle || '9. Grouped Vertical Bar',
        subtitle: args.subtitle || `${series.map((s) => s.label).join(', ')} by ${colCategory.toLowerCase()}`,
        chartKindLabel: 'Grouped Comparison Bar Chart',
        whatItShows: `For each ${colCategory.toLowerCase()}, three bars sit side by side comparing gross ${revSeries?.label || 'Income'}, ${costSeries?.label || 'Cost'}, and ${netSeries?.label || 'Net'} return.`,
        howToRead:
          'Compare the gap between the first bar (Revenue) and second bar (Cost) inside each group. When the third teal bar (Net) stands tall relative to Cost, that category turns revenue into profit efficiently.',
        keyNumbers: [
          { label: 'Highest Net Dollars', value: bestNet ? `${bestNet.cat} (${fmtMoney(bestNet.net)})` : 'N/A' },
          { label: 'Best Margin Rate', value: bestMargin ? `${bestMargin.cat} (${fmtPct(bestMargin.marginPct)})` : 'N/A' },
          { label: 'Lowest Net Group', value: worstNet ? `${worstNet.cat} (${fmtMoney(worstNet.net)})` : 'N/A' },
          { label: 'Groups Compared', value: `${categories.length} ${colCategory.toLowerCase()}s` },
        ],
        decisionTakeaway: `${
          bestMargin && bestNet && bestMargin.cat !== bestNet.cat
            ? `${bestNet.cat} generates the most net dollars (${fmtMoney(bestNet.net)}), while ${bestMargin.cat} delivers the highest profit efficiency (${fmtPct(bestMargin.marginPct)} margin).`
            : `${bestNet?.cat ?? 'The leading group'} leads both net dollars (${bestNet ? fmtMoney(bestNet.net) : ''}) and margin (${bestMargin ? fmtPct(bestMargin.marginPct) : ''}).`
        } ${ctxLine}`.trim(),
        nextSteps: [
          bestMargin
            ? `Model shifting incremental budget toward ${bestMargin.cat} (${fmtPct(bestMargin.marginPct)} margin) to raise overall return.`
            : 'Focus expansion on high-margin groups.',
          worstNet
            ? `Audit cost structure in ${worstNet.cat} (${fmtMoney(worstNet.net)} net) to reduce overhead.`
            : 'Trim overhead in lower-margin groups.',
        ],
        advisorPrompt: `Review the Grouped Bar chart comparing revenue, cost, and net: ${bestNet?.cat ?? ''} leads net dollars (${bestNet ? fmtMoney(bestNet.net) : ''}) and ${bestMargin?.cat ?? ''} leads margin rate (${bestMargin ? fmtPct(bestMargin.marginPct) : ''}). Where should we invest next?`,
      };
      break;
    }

    case 'c10_pie': {
      const slices = data.pieSlices;
      const total = Math.max(1, slices.reduce((s, d) => s + d.value, 0));
      const { peak, trough } = findPeakAndTrough(slices, (s) => s.value);
      const sorted = [...slices].sort((a, b) => b.value - a.value);
      const topTwoPct = sorted.slice(0, 2).reduce((s, d) => s + (d.value / total) * 100, 0);
      const topPct = peak ? (peak.value / total) * 100 : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || '10. Pie Chart',
        subtitle: args.subtitle || `Share of total ${colIncome.toLowerCase()}`,
        chartKindLabel: 'Proportional Pie Chart',
        whatItShows: `This chart splits 100% of plotted ${colIncome} across ${slices.length} ${colCategory.toLowerCase()} slices to highlight concentration.`,
        howToRead:
          'Larger wedges represent bigger shares of total revenue. Match slice colors with the percentage list on the right to see how heavily the portfolio leans on top segments.',
        keyNumbers: [
          { label: 'Largest Slice', value: peak ? `${peak.label} (${fmtPct(topPct)})` : 'N/A' },
          { label: 'Top 2 Combined Share', value: fmtPct(topTwoPct) },
          { label: 'Smallest Slice', value: trough ? `${trough.label} (${fmtPct((trough.value / total) * 100)})` : 'N/A' },
          { label: 'Total Plotted Value', value: fmtMoney(total) },
        ],
        decisionTakeaway: `${
          topTwoPct >= 65
            ? `Your top two categories account for ${fmtPct(topTwoPct)} of total ${colIncome}, meaning performance depends heavily on just two pillars.`
            : `Revenue share is fairly balanced, with top two slices representing ${fmtPct(topTwoPct)} of the ${fmtMoney(total)} total.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          topTwoPct >= 65 && peak
            ? `Reduce single-segment risk by setting growth targets for mid-sized slices outside ${peak.label}.`
            : `Maintain balanced diversification across your top ${Math.min(3, slices.length)} segments.`,
          'Double-check whether high-share segments match the high-margin performers in Chart 9.',
        ],
        advisorPrompt: `What does the Pie Chart concentration mean? ${peak?.label ?? ''} holds ${fmtPct(topPct)} and the top two slices hold ${fmtPct(topTwoPct)} of total ${colIncome} (${fmtMoney(total)}). Is concentration too high?`,
      };
      break;
    }

    case 'c11_donut': {
      const slices = data.donutSlices;
      const total = Math.max(1, data.donutTotal);
      const { peak, trough } = findPeakAndTrough(slices, (s) => s.value);
      const topPct = peak ? (peak.value / total) * 100 : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || '11. Donut Chart',
        subtitle: args.subtitle || `${colExpense} mix with center total`,
        chartKindLabel: 'Cost Mix Donut Chart',
        whatItShows: `This donut shows how your ${fmtMoney(total)} total ${colExpense} breaks down across ${slices.length} ${colCategory.toLowerCase()} groups.`,
        howToRead:
          'The number in the hollow center shows total combined cost. Each colored ring segment shows how big a slice each category consumes from that total.',
        keyNumbers: [
          { label: 'Total Cost Pool', value: fmtMoney(total) },
          { label: 'Largest Cost Driver', value: peak ? `${peak.label} (${fmtMoney(peak.value)} · ${fmtPct(topPct)})` : 'N/A' },
          { label: 'Smallest Cost Driver', value: trough ? `${trough.label} (${fmtMoney(trough.value)})` : 'N/A' },
          { label: 'Cost Categories', value: `${slices.length} segments` },
        ],
        decisionTakeaway: `${
          peak
            ? `${peak.label} is the single largest cost driver at ${fmtMoney(peak.value)} (${fmtPct(topPct)} of total ${colExpense}). Saving 10% here frees ${fmtMoney(peak.value * 0.1)}.`
            : `Total cost is distributed across ${slices.length} segments totaling ${fmtMoney(total)}.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          peak
            ? `Start cost-optimization reviews with ${peak.label}, where small percentage savings create the largest dollar impact.`
            : 'Focus cost reduction on the two largest segments.',
          'Compare each category cost share against its revenue share in Chart 10 to spot imbalanced spend.',
        ],
        advisorPrompt: `Review the Expense Donut chart: total cost is ${fmtMoney(total)}, led by ${peak?.label ?? ''} at ${peak ? fmtMoney(peak.value) : ''} (${fmtPct(topPct)}). Where can we cut costs with minimal downside?`,
      };
      break;
    }

    case 'c12_venn': {
      const v = data.venn;
      const unionTotal = v.onlyA + v.onlyB + v.onlyC + v.ab + v.ac + v.bc + v.abc;
      const overlapCount = v.ab + v.ac + v.bc + v.abc;
      const overlapPct = unionTotal > 0 ? (overlapCount / unionTotal) * 100 : 0;

      result = {
        chartId,
        chartTitle: args.chartTitle || '12. Venn Overlap',
        subtitle: args.subtitle || `Segment qualification across ${v.labelA}, ${v.labelB} & ${v.labelC}`,
        chartKindLabel: 'Three-Set Overlap Diagram',
        whatItShows: `This diagram counts how many records qualify for three decision traits—${v.labelA} (${v.totalA}), ${v.labelB} (${v.totalB}), and ${v.labelC} (${v.totalC})—and how many meet two or all three at once.`,
        howToRead:
          'Numbers in outer regions belong to only one trait. Numbers where circles overlap meet multiple traits together, and the center number shows records satisfying all three standards.',
        keyNumbers: [
          { label: 'Meets All 3 Criteria', value: `${v.abc} records` },
          { label: 'Multi-Criteria Overlap', value: `${overlapCount} records (${fmtPct(overlapPct)})` },
          { label: `Exclusive to ${v.labelA}`, value: `${v.onlyA} records` },
          { label: `Total ${v.labelA} / ${v.labelB} / ${v.labelC}`, value: `${v.totalA} / ${v.totalB} / ${v.totalC}` },
        ],
        decisionTakeaway: `${
          v.abc > 0
            ? `${v.abc} records meet all three benchmarks simultaneously, giving you a proven sweet-spot core while ${overlapCount} qualify on at least two traits.`
            : `Zero records currently satisfy all three criteria at once (${v.abc}), meaning any decision involves trade-offs between traits.`
        } ${ctxLine}`.trim(),
        nextSteps: [
          v.abc > 0
            ? `Study the ${v.abc} records in the center overlap as your gold-standard template.`
            : `Relax whichever benchmark (${v.labelA}, ${v.labelB}, or ${v.labelC}) is hardest to hit simultaneously.`,
          'Inspect single-trait records to see which quick fix pushes them into the multi-criteria overlap.',
        ],
        advisorPrompt: `Interpret the Venn Overlap chart: ${v.abc} records meet all three traits (${v.labelA}, ${v.labelB}, ${v.labelC}), while ${overlapCount} of ${unionTotal} meet at least two. What trade-off should we accept?`,
      };
      break;
    }

    case 'c13_pyramid': {
      const layers = data.pyramid;
      const top = layers[0];
      const base = layers[layers.length - 1];
      const total = layers.reduce((s, l) => s + l.value, 0);

      result = {
        chartId,
        chartTitle: args.chartTitle || '13. Pyramid Chart',
        subtitle: args.subtitle || 'Tiered priority spend hierarchy',
        chartKindLabel: 'Tiered Hierarchy Pyramid',
        whatItShows: `This pyramid ranks ${layers.length} funding or performance tiers from the smallest top tier (${top?.label || 'Tier 1'}) down to the widest base tier (${base?.label || 'Base'}).`,
        howToRead:
          'Each horizontal band shows both its dollar amount and percentage share of total value. The peak represents the narrowest focus tier while the bottom holds the broadest foundation.',
        keyNumbers: [
          { label: 'Widest Base Tier', value: base ? `${base.label} (${base.pct}% · ${fmtMoney(base.value)})` : 'N/A' },
          { label: 'Top Peak Tier', value: top ? `${top.label} (${top.pct}% · ${fmtMoney(top.value)})` : 'N/A' },
          { label: 'Total Across Tiers', value: fmtMoney(total) },
          { label: 'Number of Tiers', value: `${layers.length} levels` },
        ],
        decisionTakeaway: `${
          base && top
            ? `${base.label} forms the widest foundation at ${base.pct}% (${fmtMoney(base.value)}), whereas ${top.label} takes ${top.pct}% (${fmtMoney(top.value)}).`
            : 'Spend is organized across tiered priority layers.'
        } ${ctxLine}`.trim(),
        nextSteps: [
          base
            ? `Check whether ${base.label}'s ${base.pct}% share reflects intentional priority or unexamined legacy spend.`
            : 'Verify top-to-bottom budget ratios.',
          'Shift small dollars from lower-priority base tiers if strategic top-tier initiatives need funding.',
        ],
        advisorPrompt: `Advise on the Pyramid spend hierarchy: top tier is ${top?.label ?? ''} (${top?.pct ?? 0}%, ${top ? fmtMoney(top.value) : ''}) and base tier is ${base?.label ?? ''} (${base?.pct ?? 0}%, ${base ? fmtMoney(base.value) : ''}). Is our budget pyramid balanced?`,
      };
      break;
    }

    case 'c14_radar': {
      const { axes, series } = data.radar;
      const averages = series.map((s) => ({
        name: s.name,
        avg: s.values.length > 0 ? s.values.reduce((sum, v) => sum + v, 0) / s.values.length : 0,
        min: s.values.length > 0 ? Math.min(...s.values) : 0,
        max: s.values.length > 0 ? Math.max(...s.values) : 0,
        weakestAxisIdx: s.values.indexOf(Math.min(...s.values)),
      }));
      const { peak: leader } = findPeakAndTrough(averages, (a) => a.avg);
      const { peak: runnerUp } = findPeakAndTrough(
        averages.filter((a) => a.name !== leader?.name),
        (a) => a.avg
      );
      const gap = leader && runnerUp ? leader.avg - runnerUp.avg : 0;
      const weakestAxis =
        leader && leader.weakestAxisIdx >= 0 ? axes[leader.weakestAxisIdx] : axes[0] || 'Criteria';

      result = {
        chartId,
        chartTitle: args.chartTitle || '14. Radar / Spider',
        subtitle: args.subtitle || `Normalized top-${series.length} alternatives across ${axes.length} criteria`,
        chartKindLabel: 'Multi-Criteria Radar Chart',
        whatItShows: `This spider web compares your top ${series.length} alternatives (${series.map((s) => s.name).join(', ')}) side by side on a 0–100 scale across ${axes.join(', ')}.`,
        howToRead:
          'Points closer to the outer ring are stronger (closer to 100). A larger, rounder colored shape means balanced strength across every factor; inward dips reveal specific weak spots.',
        keyNumbers: [
          { label: 'Highest All-Round Score', value: leader ? `${leader.name} (${Math.round(leader.avg)}/100 avg)` : 'N/A' },
          { label: 'Runner-Up Average', value: runnerUp ? `${runnerUp.name} (${Math.round(runnerUp.avg)}/100 avg)` : 'N/A' },
          { label: 'Overall Score Margin', value: `${gap.toFixed(1)} pts` },
          { label: `Leader's Weakest Axis`, value: leader ? `${weakestAxis} (${Math.round(leader.min)}/100)` : 'N/A' },
        ],
        decisionTakeaway: `${
          leader
            ? `${leader.name} covers the strongest overall footprint (${Math.round(leader.avg)}/100 average)${
                runnerUp ? `, outscoring ${runnerUp.name} by ${gap.toFixed(1)} points.` : '.'
              } Its main trade-off is ${weakestAxis} (${Math.round(leader.min)}/100).`
            : 'Top alternatives show distinct trade-offs across normalized criteria.'
        } ${ctxLine}`.trim(),
        nextSteps: [
          leader
            ? `Verify whether ${leader.name}'s lower score on ${weakestAxis} (${Math.round(leader.min)}/100) is acceptable for your team.`
            : 'Check each candidate’s lowest axis score.',
          gap < 6 && leader && runnerUp
            ? `Because ${leader.name} and ${runnerUp.name} are separated by only ${gap.toFixed(1)} points, adjust priority weights in Settings to double-check the winner.`
            : 'Lock weights once top criteria align with team priorities.',
        ],
        advisorPrompt: `Compare the top options on the Radar chart: ${averages.map((a) => `${a.name} averages ${Math.round(a.avg)}/100`).join(', ')}. Leader ${leader?.name ?? ''} scores lowest on ${weakestAxis} (${leader ? Math.round(leader.min) : 0}/100). Should we pick ${leader?.name ?? 'the leader'}?`,
      };
      break;
    }

    default: {
      result = {
        chartId,
        chartTitle: args.chartTitle || 'Chart Overview',
        subtitle: args.subtitle || `${colIncome} and ${colSecondary} analysis`,
        chartKindLabel: 'Analytics Chart',
        whatItShows: `This chart summarizes ${colIncome}, ${colExpense}, and ${colRisk} across ${data.totals.rowCount.toLocaleString()} records in ${datasetTag}.`,
        howToRead:
          'Compare heights, positions, or percentages across categories and time periods to spot leaders, outliers, and cost pressure.',
        keyNumbers: [
          { label: `Total ${colIncome}`, value: fmtMoney(data.totals.income) },
          { label: `Total ${colExpense}`, value: fmtMoney(data.totals.expense) },
          { label: 'Net Balance', value: fmtMoney(data.totals.balance) },
          { label: 'Records Analyzed', value: data.totals.rowCount.toLocaleString() },
        ],
        decisionTakeaway: `Overall inflows reach ${fmtMoney(data.totals.income)} against ${fmtMoney(data.totals.expense)} in costs. ${ctxLine}`.trim(),
        nextSteps: [
          'Inspect individual spikes and top-ranked categories before finalizing weights.',
          'Export this visual with your Decision Report for stakeholder review.',
        ],
        advisorPrompt: `Explain what the ${args.chartTitle || 'active'} chart shows for ${datasetTag} with net balance ${fmtMoney(data.totals.balance)}.`,
      };
      break;
    }
  }

  // Append active anomaly awareness gently if relevant and non-jargon
  if (dataCheckNote) {
    const cleanNote = sanitizePlainEnglish(dataCheckNote);
    if (cleanNote && cleanNote.length < 110) {
      result.nextSteps = [
        ...result.nextSteps.slice(0, 1),
        `Note from data check: ${cleanNote}`,
      ];
    }
  }

  return {
    ...result,
    chartTitle: sanitizePlainEnglish(result.chartTitle),
    subtitle: sanitizePlainEnglish(result.subtitle),
    whatItShows: sanitizePlainEnglish(result.whatItShows),
    howToRead: sanitizePlainEnglish(result.howToRead),
    keyNumbers: result.keyNumbers.map((k) => ({
      label: sanitizePlainEnglish(k.label),
      value: sanitizePlainEnglish(k.value),
    })),
    decisionTakeaway: sanitizePlainEnglish(result.decisionTakeaway),
    nextSteps: result.nextSteps.map((s) => sanitizePlainEnglish(s)),
    advisorPrompt: sanitizePlainEnglish(result.advisorPrompt),
  };
}

export function explainSelectedCharts(args: {
  chartItems: { chartId: string; chartTitle?: string; subtitle?: string }[];
  data: DashboardChartData;
  profile?: CompactDatasetProfile | null;
  scoreResult?: DeterministicScoreResult | null;
  confidence?: ConfidenceBreakdown | null;
}): ChartExplanation[] {
  return args.chartItems.map((item) =>
    explainChart({
      chartId: item.chartId,
      chartTitle: item.chartTitle,
      subtitle: item.subtitle,
      data: args.data,
      profile: args.profile,
      scoreResult: args.scoreResult,
      confidence: args.confidence,
    })
  );
}
