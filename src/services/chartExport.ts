import type {
  ApprovedDecisionContract,
  CompactDatasetProfile,
  ConfidenceBreakdown,
  DeterministicScoreResult,
  MissionState,
  PredictionAccuracyReport,
} from '../types/decisionPipeline.ts';

export interface ChartExportMeta {
  title: string;
  subtitle?: string;
  columns?: string[];
  missionId?: string | null;
  calculationVersion?: string;
  confidencePct?: number | null;
  accuracyPct?: number | null;
}

function safeFileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'chart';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportChartAsCsv(rows: Record<string, unknown>[], meta: ChartExportMeta) {
  if (!rows || rows.length === 0) return;
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const header = `# ${meta.title} | mission=${meta.missionId || 'local'} | calc=${meta.calculationVersion || 'v1'} | exported=${new Date().toISOString()}`;
  const csvLines = [
    header,
    cols.map(escapeCsvCell).join(','),
    ...rows.map((r) => cols.map((c) => escapeCsvCell(r[c])).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${safeFileSlug(meta.title)}.csv`);
}

export function exportChartAsSvg(container: HTMLElement | null, meta: ChartExportMeta): boolean {
  if (!container) return false;
  const svg = container.querySelector('svg.recharts-surface') || container.querySelector('svg');
  if (!svg) return false;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const rect = svg.getBoundingClientRect();
  const w = Math.max(400, Math.round(rect.width || 600));
  const h = Math.max(240, Math.round(rect.height || 300));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));

  // Wrap inside clean obsidian metadata frame
  const stamped = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w + 32}" height="${h + 74}" viewBox="0 0 ${w + 32} ${h + 74}">
  <rect width="100%" height="100%" fill="#11151B" stroke="#232A35" />
  <text x="16" y="24" fill="#EEF2F7" font-family="Space Grotesk, sans-serif" font-size="13" font-weight="600">${meta.title.replace(/[<>&]/g, '')}</text>
  <text x="16" y="40" fill="#9AA6B8" font-family="IBM Plex Mono, monospace" font-size="10">${(meta.subtitle || '').replace(/[<>&]/g, '')}</text>
  <g transform="translate(16, 48)">${new XMLSerializer().serializeToString(clone)}</g>
  <text x="16" y="${h + 62}" fill="#6E7B90" font-family="IBM Plex Mono, monospace" font-size="9">Mission: ${meta.missionId || 'local'} · Calc: ${meta.calculationVersion || 'v1'}${meta.confidencePct != null ? ` · Conf: ${meta.confidencePct}%` : ''}${meta.accuracyPct != null ? ` · Acc: ${meta.accuracyPct}%` : ''} · ${new Date().toISOString().slice(0, 19)}Z</text>
</svg>`;
  const blob = new Blob([stamped], { type: 'image/svg+xml;charset=utf-8;' });
  triggerDownload(blob, `${safeFileSlug(meta.title)}.svg`);
  return true;
}

export async function exportChartAsPng(container: HTMLElement | null, meta: ChartExportMeta): Promise<boolean> {
  if (!container) return false;
  const dpr = 2; // crisp 2x export
  const padX = 24;
  const headerH = 54;
  const footerH = 34;

  const canvasEl = container.querySelector('canvas');
  const svgEl = container.querySelector('svg.recharts-surface') || container.querySelector('svg');
  if (!canvasEl && !svgEl) return false;

  const targetRect = (canvasEl || svgEl)!.getBoundingClientRect();
  const plotW = Math.max(460, Math.round(targetRect.width || 600));
  const plotH = Math.max(220, Math.round(targetRect.height || 260));
  const totalW = plotW + padX * 2;
  const totalH = plotH + headerH + footerH;

  const out = document.createElement('canvas');
  out.width = totalW * dpr;
  out.height = totalH * dpr;
  const ctx = out.getContext('2d');
  if (!ctx) return false;
  ctx.scale(dpr, dpr);

  // Obsidian background & border
  ctx.fillStyle = '#11151B';
  ctx.fillRect(0, 0, totalW, totalH);
  ctx.strokeStyle = '#232A35';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, totalW - 1, totalH - 1);

  // Header metadata
  ctx.fillStyle = '#EEF2F7';
  ctx.font = '600 13px "Space Grotesk", sans-serif';
  ctx.fillText(meta.title.slice(0, 72), padX, 24);
  ctx.fillStyle = '#9AA6B8';
  ctx.font = '10px "IBM Plex Mono", monospace';
  const sub = meta.subtitle || (meta.columns?.length ? `Cols: ${meta.columns.join(', ')}` : '');
  ctx.fillText(sub.slice(0, 96), padX, 40);

  // Draw plot surface
  if (canvasEl) {
    ctx.drawImage(canvasEl, padX, headerH, plotW, plotH);
  } else if (svgEl) {
    const svgClone = svgEl.cloneNode(true) as SVGSVGElement;
    svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svgClone.setAttribute('width', String(plotW));
    svgClone.setAttribute('height', String(plotH));
    const xml = new XMLSerializer().serializeToString(svgClone);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, padX, headerH, plotW, plotH);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });
  }

  // Footer stamp
  ctx.fillStyle = '#6E7B90';
  ctx.font = '10px "IBM Plex Mono", monospace';
  const stampParts = [
    `Mission: ${meta.missionId || 'local'}`,
    `Calc: ${meta.calculationVersion || 'v1'}`,
    meta.confidencePct != null ? `Conf: ${meta.confidencePct}%` : null,
    meta.accuracyPct != null ? `Acc: ${meta.accuracyPct}%` : null,
    new Date().toISOString().slice(0, 19) + 'Z',
  ].filter(Boolean);
  ctx.fillText(stampParts.join('  ·  '), padX, totalH - 12);

  await new Promise<void>((resolve) => {
    out.toBlob((blob) => {
      if (blob) triggerDownload(blob, `${safeFileSlug(meta.title)}.png`);
      resolve();
    }, 'image/png');
  });
  return true;
}

export function exportDecisionReportBundle(params: {
  profile: CompactDatasetProfile;
  mission: MissionState;
  scoreResult: DeterministicScoreResult | null;
  prediction: PredictionAccuracyReport | null;
  confidence: ConfidenceBreakdown | null;
  contract: ApprovedDecisionContract | null;
  chartManifest: { id: string; title: string; kind: string; reason: string }[];
}) {
  const { profile, mission, scoreResult, prediction, confidence, contract, chartManifest } = params;
  const bundle = {
    exportedAt: new Date().toISOString(),
    schemaVersion: profile.schemaVersion,
    datasetFingerprint: profile.fingerprint,
    datasetProfile: profile,
    mission: {
      missionId: mission.missionId,
      status: mission.status,
      calculationVersion: mission.calculationVersion,
      startedAt: mission.startedAt,
      completedAt: mission.completedAt,
      stages: {
        data: mission.stages.data.output,
        analysis: mission.stages.analysis.output,
        risk: mission.stages.risk.output,
        recommendation: mission.stages.recommendation.output,
      },
    },
    deterministicScoring: scoreResult,
    predictionAccuracy: prediction,
    confidenceBreakdown: confidence,
    approvedDecisionContract: contract,
    chartManifest,
  };

  // Download structured JSON report bundle
  const jsonBlob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8;' });
  triggerDownload(jsonBlob, `${safeFileSlug(profile.datasetName)}-decision-bundle.json`);

  // Also download printable Markdown decision summary
  const mdLines = [
    `# DecisionOS Report — ${profile.datasetName}`,
    `- Exported: ${bundle.exportedAt}`,
    `- Mission ID: ${mission.missionId || 'local'}`,
    `- Calculation Version: ${mission.calculationVersion}`,
    `- Dataset Fingerprint: ${profile.fingerprint}`,
    `- Data Quality Score: ${profile.dataQualityScore}% (Completeness ${profile.completenessScore}%, Uniqueness ${profile.uniquenessScore}%, Anomaly Rate ${profile.anomalyRatePct}%)`,
    `- State: ${contract ? 'Approved Decision' : 'Recommendation'}`,
    '',
    '## Selected Best Decision & Confidence',
    scoreResult?.winner
      ? `- Winner: **${scoreResult.winner.alternative}** (Score: ${scoreResult.winner.activeScore}, Method: ${scoreResult.method.toUpperCase()}, Margin vs #2: ${scoreResult.marginVsRunnerUp}, MC Rank-#1 Stability: ${scoreResult.monteCarlo.winnerStabilityPct}%)`
      : '- No deterministic ranking computed yet.',
    confidence ? `- Decision Confidence: **${confidence.overallPct}%** (\`${confidence.formulaText}\`)` : '',
    '',
    '## Predictive Output & Accuracy',
    prediction
      ? `| Metric | Predicted | 95% CI | Acc % | R² | MAE | RMSE | MAPE | Method | Status |\n|---|---|---|---|---|---|---|---|---|---|\n| ${prediction.targetColumn || '—'} | ${prediction.predictedValue ?? 'N/A'} | ${prediction.ciLower != null && prediction.ciUpper != null ? `${prediction.ciLower} – ${prediction.ciUpper}` : 'N/A'} | ${prediction.modelAccuracyPct ?? 'N/A'} | ${prediction.rSquared ?? 'N/A'} | ${prediction.mae ?? 'N/A'} | ${prediction.rmse ?? 'N/A'} | ${prediction.mape ?? 'N/A'} | ${prediction.method} | ${prediction.status} |`
      : '- Not evaluated.',
    '',
    '## Sealed Approval Contract',
    contract
      ? `- Contract ID: \`${contract.id}\`\n- SHA-256 Digest: \`${contract.sha256}\`\n- Approved by: ${contract.payload.approverName} at ${contract.payload.timestamp}\n- Note: ${contract.payload.approverNote}`
      : '- Not yet approved (remains in Recommendation state).',
    '',
    `## Chart Manifest (${chartManifest.length} views)`,
    ...chartManifest.map((c) => `- **${c.title}** (\`${c.kind}\`): ${c.reason}`),
  ];

  const mdBlob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  triggerDownload(mdBlob, `${safeFileSlug(profile.datasetName)}-decision-summary.md`);
}
