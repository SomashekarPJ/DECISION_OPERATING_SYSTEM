import { buildColumnarAndProfile } from '../services/columnarEngine.ts';
import { ColumnarDataset } from '../types/engine.ts';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export interface SampleDatasetSpec {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  schemaHint: string;
  build: () => ColumnarDataset;
}

/**
 * Sample A: Cloud Service Reliability (Datetime + Numeric + Categorical + Boolean Outcome)
 * Synthesizes: Time-Series Trend, Cohort Bars, Scatter, Histogram, Stacked Outcome, Correlation Heatmap
 */
function buildCloudReliabilityDataset(): ColumnarDataset {
  const rng = mulberry32(42101);
  const services = ['auth-gateway', 'payments-api', 'search-index', 'ingest-worker', 'billing-core', 'edge-proxy'];
  const regions = ['us-east-1', 'us-west-2', 'eu-central-1', 'ap-southeast-1'];
  const rows: Record<string, unknown>[] = [];
  const startMs = Date.UTC(2026, 0, 1);
  const count = 1800;

  for (let i = 0; i < count; i++) {
    const dayOffset = Math.floor((i / count) * 120);
    const ts = new Date(startMs + dayOffset * 86_400_000 + Math.floor(rng() * 86_400_000));
    const service = services[Math.floor(rng() * services.length)];
    const region = regions[Math.floor(rng() * regions.length)];

    const svcBias =
      service === 'payments-api' ? 1.35 : service === 'search-index' ? 1.25 : service === 'edge-proxy' ? 0.65 : 1.0;
    const regionBias = region === 'ap-southeast-1' ? 1.18 : region === 'eu-central-1' ? 1.08 : 1.0;
    // Inject a visible multi-day incident spike around day 72-80
    const incidentSpike = dayOffset >= 72 && dayOffset <= 80 && service === 'payments-api' ? 2.15 : 1.0;

    const cpu = Math.max(8, Math.min(99, 44 * svcBias + randNormal(rng) * 11 + (incidentSpike > 1 ? 26 : 0)));
    const latency = Math.max(
      12,
      (45 + cpu * 2.15 * regionBias + randNormal(rng) * 28) * incidentSpike
    );
    const errorRate = Math.max(
      0.02,
      Math.min(18, 0.25 + (latency / 120) ** 1.7 + randNormal(rng) * 0.45 + (incidentSpike > 1 ? 3.8 : 0))
    );
    const costUsd = Math.max(12, 85 * svcBias + cpu * 2.4 + randNormal(rng) * 19);
    const breached = latency > 265 || errorRate > 3.8;

    rows.push({
      incident_id: `INC-${String(10000 + i)}`,
      timestamp: ts.toISOString(),
      service,
      region,
      latency_ms: Math.round(latency * 10) / 10,
      error_rate_pct: Math.round(errorRate * 100) / 100,
      cpu_pct: Math.round(cpu * 10) / 10,
      cost_usd: Math.round(costUsd * 100) / 100,
      sla_breached: breached ? 'true' : 'false',
    });
  }

  const cols = [
    'incident_id',
    'timestamp',
    'service',
    'region',
    'latency_ms',
    'error_rate_pct',
    'cpu_pct',
    'cost_usd',
    'sla_breached',
  ];
  const { columnNames, vectors, profile } = buildColumnarAndProfile(rows, cols);
  return {
    meta: {
      id: 'builtin-cloud-reliability',
      name: 'Cloud Service Reliability',
      sourceFormat: 'builtin',
      description: '1,800 telemetry records with timestamps, latency/error correlations, and SLA outcomes.',
      sizeBytes: 184_000,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      importedAt: '2026-12-01T00:00:00.000Z',
      isBuiltIn: true,
    },
    columnNames,
    vectors,
    profile,
  };
}

/**
 * Sample B: Clinical Trial Biomarkers (NO DATETIME COLUMN!)
 * Proves Automatic Chart Synthesis omits time-series charts completely and builds
 * Scatter, Dual Histograms, Cohort Bars, Stacked Response Breakdown, Correlation Heatmap.
 */
function buildClinicalBiomarkersDataset(): ColumnarDataset {
  const rng = mulberry32(99103);
  const arms = ['Placebo', 'Low-Dose', 'High-Dose', 'Combo-Therapy'];
  const sites = ['Boston-MGH', 'Zurich-USZ', 'Tokyo-UT', 'Toronto-UHN', 'London-UCL'];
  const rows: Record<string, unknown>[] = [];
  const count = 640;

  for (let i = 0; i < count; i++) {
    const arm = arms[Math.floor(rng() * arms.length)];
    const site = sites[Math.floor(rng() * sites.length)];
    const age = Math.round(Math.max(21, Math.min(82, 52 + randNormal(rng) * 12)));
    const bmi = Math.round(Math.max(17.5, Math.min(41, 26.2 + randNormal(rng) * 4.4)) * 10) / 10;

    const armEffect = arm === 'Combo-Therapy' ? 1.45 : arm === 'High-Dose' ? 1.2 : arm === 'Low-Dose' ? 0.65 : 0.1;
    const biomarkerA = Math.max(5, 42 + bmi * 0.9 - armEffect * 12 + randNormal(rng) * 9);
    const biomarkerB = Math.max(2, 18 + biomarkerA * 0.78 + randNormal(rng) * 7.5);
    const adverseScore = Math.max(
      0,
      Math.min(100, 18 + armEffect * 22 + (age > 65 ? 14 : 0) + randNormal(rng) * 11)
    );
    const responseStatus =
      adverseScore > 64 ? 'Dropout' : armEffect > 0.9 && biomarkerA < 56 ? 'Responder' : 'Stable';
    const daysInStudy = Math.round(
      Math.max(12, Math.min(365, responseStatus === 'Dropout' ? 45 + rng() * 90 : 180 + rng() * 185))
    );

    rows.push({
      patient_id: `SUBJ-${String(2001 + i)}`,
      arm,
      site,
      age,
      bmi,
      biomarker_a: Math.round(biomarkerA * 100) / 100,
      biomarker_b: Math.round(biomarkerB * 100) / 100,
      adverse_score: Math.round(adverseScore * 10) / 10,
      days_in_study: daysInStudy,
      response_status: responseStatus,
    });
  }

  const cols = [
    'patient_id',
    'arm',
    'site',
    'age',
    'bmi',
    'biomarker_a',
    'biomarker_b',
    'adverse_score',
    'days_in_study',
    'response_status',
  ];
  const { columnNames, vectors, profile } = buildColumnarAndProfile(rows, cols);
  return {
    meta: {
      id: 'builtin-clinical-biomarkers',
      name: 'Clinical Trial Biomarkers',
      sourceFormat: 'builtin',
      description: '640 subject records with NO datetime column — demonstrates automatic omission of time-series.',
      sizeBytes: 76_400,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      importedAt: '2026-12-01T00:00:00.000Z',
      isBuiltIn: true,
    },
    columnNames,
    vectors,
    profile,
  };
}

/**
 * Sample C: Retail Unit Economics (Dates + Revenue/Margin/Discount + Refund Outcomes)
 */
function buildRetailEconomicsDataset(): ColumnarDataset {
  const rng = mulberry32(77312);
  const channels = ['Direct-Web', 'Marketplace', 'Enterprise', 'Partner-API', 'Retail-POS'];
  const categories = ['Hardware', 'Subscriptions', 'Accessories', 'Services', 'Bundles'];
  const rows: Record<string, unknown>[] = [];
  const startMs = Date.UTC(2025, 6, 1);
  const count = 950;

  for (let i = 0; i < count; i++) {
    const dayOffset = Math.floor((i / count) * 240);
    const d = new Date(startMs + dayOffset * 86_400_000);
    const channel = channels[Math.floor(rng() * channels.length)];
    const category = categories[Math.floor(rng() * categories.length)];

    const basePrice =
      category === 'Enterprise' ? 1400 : category === 'Hardware' ? 680 : category === 'Bundles' ? 520 : category === 'Subscriptions' ? 240 : 95;
    const seasonal = 1 + 0.18 * Math.sin((dayOffset / 240) * Math.PI * 2);
    const discountPct = Math.max(0, Math.min(48, (channel === 'Marketplace' ? 16 : 8) + randNormal(rng) * 7.5));
    const revenue = Math.max(35, basePrice * seasonal * (1 - discountPct / 100) + randNormal(rng) * (basePrice * 0.14));
    const cogsRatio = category === 'Subscriptions' ? 0.24 : category === 'Services' ? 0.48 : 0.62;
    const cogs = Math.max(10, basePrice * seasonal * cogsRatio + randNormal(rng) * (basePrice * 0.05));
    const grossMarginPct = ((revenue - cogs) / Math.max(1, revenue)) * 100;
    const refundFlag = discountPct > 28 || grossMarginPct < 8 || rng() < 0.04;

    rows.push({
      order_id: `ORD-${String(50000 + i)}`,
      order_date: d.toISOString().slice(0, 10),
      channel,
      category,
      revenue: Math.round(revenue * 100) / 100,
      cogs: Math.round(cogs * 100) / 100,
      discount_pct: Math.round(discountPct * 10) / 10,
      gross_margin_pct: Math.round(grossMarginPct * 10) / 10,
      refund_flag: refundFlag ? 'true' : 'false',
    });
  }

  const cols = [
    'order_id',
    'order_date',
    'channel',
    'category',
    'revenue',
    'cogs',
    'discount_pct',
    'gross_margin_pct',
    'refund_flag',
  ];
  const { columnNames, vectors, profile } = buildColumnarAndProfile(rows, cols);
  return {
    meta: {
      id: 'builtin-retail-economics',
      name: 'Retail Unit Economics',
      sourceFormat: 'builtin',
      description: '950 order-level unit economics rows tracking discount erosion, margin, and refunds.',
      sizeBytes: 98_200,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      importedAt: '2026-12-01T00:00:00.000Z',
      isBuiltIn: true,
    },
    columnNames,
    vectors,
    profile,
  };
}

export const SAMPLE_DATASETS: SampleDatasetSpec[] = [
  {
    id: 'builtin-cloud-reliability',
    name: 'Cloud Service Reliability',
    shortLabel: 'Cloud Telemetry (1.8k)',
    description: 'Timestamped service latency, errors, CPU, cost & SLA outcomes.',
    schemaHint: 'Datetime + 4 Numerics + 2 Cohorts + Boolean',
    build: buildCloudReliabilityDataset,
  },
  {
    id: 'builtin-clinical-biomarkers',
    name: 'Clinical Trial Biomarkers',
    shortLabel: 'Clinical Study (No Dates)',
    description: 'Cohort trial metrics with NO datetime column (time-series omitted).',
    schemaHint: '5 Numerics + 2 Cohorts + Outcome (No Dates)',
    build: buildClinicalBiomarkersDataset,
  },
  {
    id: 'builtin-retail-economics',
    name: 'Retail Unit Economics',
    shortLabel: 'Retail Finance (950)',
    description: 'Order revenue, COGS, discounting, gross margin & refund flags.',
    schemaHint: 'Date + 4 Numerics + 2 Cohorts + Boolean',
    build: buildRetailEconomicsDataset,
  },
];
