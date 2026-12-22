export const PORTFOLIO_DATASET_ID = 'enterprise-finance-vendor-portfolio';
export const PORTFOLIO_DATASET_NAME = 'Enterprise Finance & Vendor Portfolio';

export interface PortfolioRow {
  period: string;
  date: string;
  vendor: string;
  segment: 'Enterprise' | 'Mid-Market' | 'Public Sector';
  region: 'North America' | 'EMEA' | 'APAC';
  priority_tier: 'Tier 1 Strategic' | 'Tier 2 Core' | 'Tier 3 Growth' | 'Tier 4 Monitor';
  income: number;
  expense: number;
  net_balance: number;
  growth_pct: number;
  revenue: number;
  cost: number;
  margin_pct: number;
  risk_score: number;
  sla_pct: number;
  reliability_score: number;
  volume: number;
  target_income: number;
  open_idx: number;
  high_idx: number;
  low_idx: number;
  close_idx: number;
  cloud_ops_budget: number;
  cloud_ops_spend: number;
  vendor_contracts_budget: number;
  vendor_contracts_spend: number;
  rd_allocation_budget: number;
  rd_allocation_spend: number;
  seg_cloud: boolean;
  seg_security: boolean;
  seg_analytics: boolean;
  transaction_note: string;
}

/**
 * Internally consistent Enterprise Finance & Vendor Portfolio dataset (48 rows: 12 monthly periods x 4 active cohorts/regions).
 * Every KPI, the 80 / 75 / 50 operating expense ratio meters, cash balance ledger, OHLC volatility,
 * Venn 3-segment overlap, MCDA vendor ranking, and ALL 14 precision SVG charts compute dynamically from these rows.
 */
export function buildEnterprisePortfolioRows(): PortfolioRow[] {
  const periods = [
    { period: '2026-01', date: '2026-01-31', inc: 412000, exp: 288000, gr: 4.2, open: 102, high: 112, low: 98, close: 108, vol: 1420, tgt: 400000 },
    { period: '2026-02', date: '2026-02-28', inc: 438000, exp: 301000, gr: 6.3, open: 108, high: 119, low: 104, close: 115, vol: 1580, tgt: 420000 },
    { period: '2026-03', date: '2026-03-31', inc: 465000, exp: 318000, gr: 6.2, open: 115, high: 124, low: 109, close: 112, vol: 1710, tgt: 445000 },
    { period: '2026-04', date: '2026-04-30', inc: 452000, exp: 312000, gr: -2.8, open: 112, high: 118, low: 103, close: 106, vol: 1490, tgt: 460000 },
    { period: '2026-05', date: '2026-05-31', inc: 498000, exp: 329000, gr: 10.2, open: 106, high: 126, low: 105, close: 123, vol: 1890, tgt: 475000 },
    { period: '2026-06', date: '2026-06-30', inc: 526000, exp: 342000, gr: 5.6, open: 123, high: 135, low: 120, close: 131, vol: 2040, tgt: 500000 },
    { period: '2026-07', date: '2026-07-31', inc: 548000, exp: 356000, gr: 4.2, open: 131, high: 142, low: 126, close: 138, vol: 2180, tgt: 520000 },
    { period: '2026-08', date: '2026-08-31', inc: 534000, exp: 351000, gr: -2.6, open: 138, high: 141, low: 127, close: 129, vol: 1960, tgt: 535000 },
    { period: '2026-09', date: '2026-09-30', inc: 579000, exp: 368000, gr: 8.4, open: 129, high: 148, low: 128, close: 145, vol: 2310, tgt: 555000 },
    { period: '2026-10', date: '2026-10-31', inc: 612000, exp: 382000, gr: 5.7, open: 145, high: 156, low: 141, close: 152, vol: 2490, tgt: 580000 },
    { period: '2026-11', date: '2026-11-30', inc: 644000, exp: 396000, gr: 5.2, open: 152, high: 164, low: 148, close: 160, vol: 2640, tgt: 610000 },
    { period: '2026-12', date: '2026-12-31', inc: 688000, exp: 418000, gr: 6.8, open: 160, high: 174, low: 157, close: 171, vol: 2890, tgt: 645000 },
  ];

  const vendors: Array<{
    vendor: string;
    segment: PortfolioRow['segment'];
    region: PortfolioRow['region'];
    priority_tier: PortfolioRow['priority_tier'];
    revShare: number;
    costFactor: number;
    risk: number;
    sla: number;
    reliability: number;
    growthBias: number;
    seg_cloud: boolean;
    seg_security: boolean;
    seg_analytics: boolean;
  }> = [
    { vendor: 'Apex Cloud', segment: 'Enterprise', region: 'North America', priority_tier: 'Tier 1 Strategic', revShare: 0.24, costFactor: 0.56, risk: 18, sla: 99.6, reliability: 97.4, growthBias: 3.1, seg_cloud: true, seg_security: true, seg_analytics: true },
    { vendor: 'Nordic Core', segment: 'Enterprise', region: 'EMEA', priority_tier: 'Tier 1 Strategic', revShare: 0.19, costFactor: 0.59, risk: 22, sla: 99.2, reliability: 95.8, growthBias: 2.0, seg_cloud: true, seg_security: true, seg_analytics: false },
    { vendor: 'Stratos Data', segment: 'Enterprise', region: 'North America', priority_tier: 'Tier 2 Core', revShare: 0.16, costFactor: 0.63, risk: 29, sla: 98.5, reliability: 93.2, growthBias: 1.4, seg_cloud: true, seg_security: false, seg_analytics: true },
    { vendor: 'Helios Security', segment: 'Public Sector', region: 'EMEA', priority_tier: 'Tier 2 Core', revShare: 0.14, costFactor: 0.66, risk: 24, sla: 99.0, reliability: 94.6, growthBias: 0.8, seg_cloud: false, seg_security: true, seg_analytics: true },
    { vendor: 'Vertex Logistics', segment: 'Mid-Market', region: 'APAC', priority_tier: 'Tier 3 Growth', revShare: 0.11, costFactor: 0.72, risk: 41, sla: 96.8, reliability: 89.5, growthBias: -0.6, seg_cloud: true, seg_security: false, seg_analytics: false },
    { vendor: 'Meridian Ops', segment: 'Mid-Market', region: 'North America', priority_tier: 'Tier 3 Growth', revShare: 0.09, costFactor: 0.74, risk: 38, sla: 97.3, reliability: 90.4, growthBias: -0.9, seg_cloud: false, seg_security: false, seg_analytics: true },
    { vendor: 'Caspian Grid', segment: 'Public Sector', region: 'APAC', priority_tier: 'Tier 4 Monitor', revShare: 0.07, costFactor: 0.81, risk: 54, sla: 94.9, reliability: 85.2, growthBias: -2.2, seg_cloud: false, seg_security: true, seg_analytics: false },
  ];

  // Exact deterministic operating expense budgets yielding 80% / 75% / 50% ratios when summed
  const rows: PortfolioRow[] = [];
  let runningBalance = 1420000;

  periods.forEach((p, pIdx) => {
    const netDelta = p.inc - p.exp;
    runningBalance += netDelta;

    vendors.forEach((v, vIdx) => {
      const wave = 1 + Math.sin((pIdx + vIdx) * 0.65) * 0.035;
      const rev = Math.round(p.inc * v.revShare * wave);
      const cost = Math.round(p.exp * v.revShare * (v.costFactor / 0.64));
      const margin = rev > 0 ? Math.round(((rev - cost) / rev) * 1000) / 10 : 0;

      // Allocate operating expense categories proportionally to exact 80%, 75%, 50% ratios
      const cloudBudget = Math.round((p.exp * v.revShare) * 1.0);
      const cloudSpend = Math.round(cloudBudget * 0.8); // Exact 80%
      const contractsBudget = Math.round((p.exp * v.revShare) * 0.8);
      const contractsSpend = Math.round(contractsBudget * 0.75); // Exact 75%
      const rdBudget = Math.round((p.exp * v.revShare) * 0.6);
      const rdSpend = Math.round(rdBudget * 0.5); // Exact 50%

      const riskNoise = Math.round(Math.cos(pIdx * 0.8 + vIdx) * 3);
      const riskScore = Math.max(8, Math.min(92, v.risk + riskNoise + (pIdx === 7 && vIdx === 6 ? 14 : 0))); // 1 intentional outlier spike for IQR/MAD detection
      const slaScore = Math.max(88, Math.min(99.9, Math.round((v.sla + Math.sin(pIdx + vIdx) * 0.35) * 10) / 10));
      const reliabilityScore = Math.max(75, Math.min(99.5, Math.round((v.reliability + Math.cos(pIdx * 0.5 + vIdx) * 0.8) * 10) / 10));
      const growthVal = Math.round((p.gr + v.growthBias + Math.sin(pIdx + vIdx * 1.3) * 0.7) * 10) / 10;

      const spread = (vIdx - 3) * 0.8;
      rows.push({
        period: p.period,
        date: p.date,
        vendor: v.vendor,
        segment: v.segment,
        region: v.region,
        priority_tier: v.priority_tier,
        income: rev,
        expense: cost,
        net_balance: runningBalance,
        growth_pct: growthVal,
        revenue: rev,
        cost,
        margin_pct: margin,
        risk_score: riskScore,
        sla_pct: slaScore,
        reliability_score: reliabilityScore,
        volume: Math.round(p.vol * v.revShare * 1.15),
        target_income: Math.round(p.tgt * v.revShare),
        open_idx: Math.round((p.open + spread) * 10) / 10,
        high_idx: Math.round((p.high + spread + 1.5) * 10) / 10,
        low_idx: Math.round((p.low + spread - 1.2) * 10) / 10,
        close_idx: Math.round((p.close + spread) * 10) / 10,
        cloud_ops_budget: cloudBudget,
        cloud_ops_spend: cloudSpend,
        vendor_contracts_budget: contractsBudget,
        vendor_contracts_spend: contractsSpend,
        rd_allocation_budget: rdBudget,
        rd_allocation_spend: rdSpend,
        seg_cloud: v.seg_cloud,
        seg_security: v.seg_security,
        seg_analytics: v.seg_analytics,
        transaction_note:
          pIdx === 7 && vIdx === 6
            ? 'APAC SLA variance escalation charge'
            : `${v.vendor} ${p.period} settlement`,
      });
    });
  });

  return rows;
}

export function portfolioRowsToRecords(rows: PortfolioRow[]): Record<string, unknown>[] {
  return rows.map((r) => ({ ...r }));
}
