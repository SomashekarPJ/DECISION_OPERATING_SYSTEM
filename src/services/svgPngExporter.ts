import JSZip from 'jszip';
import type { ApprovedDecisionContract, ConfidenceBreakdown, DeterministicScoreResult, PredictionAccuracyReport } from '../types/decisionPipeline.ts';
import type { ChartExplanation } from './chartExplainer.ts';

function escHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to encode blob as Data URL.'));
    reader.readAsDataURL(blob);
  });
}

function triggerDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Serializes an inline SVG element with explicit presentation attributes to a crisp 2x PNG Blob,
 * framed inside a pure #FFFFFF executive card with title, subtitle, and version/timestamp stamp.
 */
export async function svgElementToPngBlob(
  svgEl: SVGSVGElement,
  options: {
    title: string;
    subtitle?: string;
    footer?: string;
    scale?: number;
  }
): Promise<Blob> {
  const scale = options.scale ?? 2;
  const vb = svgEl.viewBox.baseVal;
  const chartW = vb && vb.width > 0 ? vb.width : svgEl.getBoundingClientRect().width || 480;
  const chartH = vb && vb.height > 0 ? vb.height : svgEl.getBoundingClientRect().height || 260;

  const padX = 28;
  const headerH = options.subtitle ? 64 : 46;
  const footerH = 30;
  const totalW = Math.ceil(chartW + padX * 2);
  const totalH = Math.ceil(chartH + headerH + footerH);

  // Clone SVG and ensure xmlns + explicit dimensions & font family
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(chartW));
  clone.setAttribute('height', String(chartH));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${chartW} ${chartH}`);
  }
  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Failed to rasterize SVG chart.'));
      i.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = totalW * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalW, totalH);

    // Subtle hairline border
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, totalW - 1, totalH - 1);

    // Title & subtitle
    ctx.fillStyle = '#102A43';
    ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(options.title, padX, 30);

    if (options.subtitle) {
      ctx.fillStyle = '#627D98';
      ctx.font = '400 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(options.subtitle, padX, 49);
    }

    // Draw exact inline SVG chart
    ctx.drawImage(img, padX, headerH, chartW, chartH);

    // Footer stamp
    ctx.strokeStyle = '#EDF2F7';
    ctx.beginPath();
    ctx.moveTo(padX, totalH - footerH);
    ctx.lineTo(totalW - padX, totalH - footerH);
    ctx.stroke();

    ctx.fillStyle = '#627D98';
    ctx.font = '400 10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText(options.footer || `DecisionOS · ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`, padX, totalH - 11);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG conversion failed.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function downloadSvgChartAsPng(
  svgEl: SVGSVGElement,
  filename: string,
  options: { title: string; subtitle?: string; footer?: string }
) {
  const blob = await svgElementToPngBlob(svgEl, { ...options, scale: 2 });
  triggerDownloadBlob(blob, filename.endsWith('.png') ? filename : `${filename}.png`);
}

export function recordsToCsvString(records: Record<string, unknown>[], maxRows = 50000): string {
  if (!records || records.length === 0) return '';
  const slice = records.slice(0, maxRows);
  const headers = Object.keys(slice[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(esc).join(','),
    ...slice.map((r) => headers.map((h) => esc(r[h])).join(',')),
  ].join('\n');
}

export function downloadCsvString(csv: string, filename: string) {
  triggerDownloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export interface ReportChartSection {
  title: string;
  subtitle?: string;
  pngDataUrl?: string;
  explanation: ChartExplanation;
}

export function buildChartExplanationsMarkdown(explanations: ChartExplanation[], datasetName: string): string {
  const header = `# Chart Explanations — ${datasetName}\n\nGenerated: ${new Date().toISOString()}\n`;
  if (explanations.length === 0) {
    return `${header}\nNo charts were selected for this report.\n`;
  }
  const sections = explanations.map((exp, idx) => {
    const stats = exp.keyNumbers.map((k) => `- **${k.label}:** ${k.value}`).join('\n');
    const steps = exp.nextSteps.map((s, i) => `${i + 1}. ${s}`).join('\n');
    return [
      `## ${idx + 1}. ${exp.chartTitle} (${exp.chartKindLabel})`,
      exp.subtitle ? `_${exp.subtitle}_` : '',
      `\n### What This Chart Is Showing\n${exp.whatItShows}`,
      `\n### How To Read It at a Glance\n${exp.howToRead}`,
      `\n### Key Numbers Found in This Chart\n${stats}`,
      `\n### What This Means for Your Decision\n${exp.decisionTakeaway}`,
      `\n### Recommended Next Steps\n${steps}`,
    ]
      .filter(Boolean)
      .join('\n');
  });
  return `${header}\n---\n\n${sections.join('\n\n---\n\n')}\n`;
}

export function buildExecutiveReportHtml(args: {
  datasetName: string;
  rowCount: number;
  calculationVersion: string;
  scoreResult: DeterministicScoreResult | null;
  prediction: PredictionAccuracyReport | null;
  confidence: ConfidenceBreakdown | null;
  latestContract: ApprovedDecisionContract | null;
  chartSections?: ReportChartSection[];
}): string {
  const { datasetName, rowCount, calculationVersion, scoreResult, prediction, confidence, latestContract, chartSections = [] } = args;
  const rowsHtml = (scoreResult?.ranking || [])
    .map(
      (r) =>
        `<tr><td>#${r.rank}</td><td>${escHtml(r.alternative)}</td><td>${r.activeScore.toFixed(4)}</td><td>${r.rank1ProbabilityPct.toFixed(1)}%</td><td>${r.mcMin.toFixed(3)} – ${r.mcMax.toFixed(3)}</td></tr>`
    )
    .join('');

  const chartsHtml =
    chartSections.length === 0
      ? ''
      : `<h2 style="margin-top:28px;">Selected Charts &amp; Plain-English Explanations</h2>
         ${chartSections
           .map((sec) => {
             const e = sec.explanation;
             const statsHtml = e.keyNumbers
               .map(
                 (k) =>
                   `<div class="stat-chip"><span class="stat-label">${escHtml(k.label)}</span><strong class="stat-val">${escHtml(k.value)}</strong></div>`
               )
               .join('');
             const stepsHtml = e.nextSteps.map((s) => `<li>${escHtml(s)}</li>`).join('');
             return `<div class="chart-card">
               <div class="chart-head">
                 <div>
                   <h3>${escHtml(sec.title)}</h3>
                   <div class="chart-sub">${escHtml(sec.subtitle || e.subtitle)} · ${escHtml(e.chartKindLabel)}</div>
                 </div>
               </div>
               ${sec.pngDataUrl ? `<img class="chart-img" src="${sec.pngDataUrl}" alt="${escHtml(sec.title)}" />` : ''}
               <div class="chart-copy">
                 <p><strong>What This Chart Is Showing:</strong> ${escHtml(e.whatItShows)}</p>
                 <p><strong>How To Read It:</strong> ${escHtml(e.howToRead)}</p>
                 <div class="stat-grid">${statsHtml}</div>
                 <p><strong>Decision Takeaway:</strong> ${escHtml(e.decisionTakeaway)}</p>
                 <ul class="steps-list">${stepsHtml}</ul>
               </div>
             </div>`;
           })
           .join('')}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>DecisionOS Executive Report — ${escHtml(datasetName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #102A43; background: #FFFFFF; margin: 32px; line-height: 1.5; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #627D98; font-size: 12px; font-family: monospace; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
  .box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; }
  .box-label { font-size: 11px; color: #627D98; text-transform: uppercase; letter-spacing: 0.04em; }
  .box-val { font-size: 20px; font-weight: 700; font-family: monospace; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #E2E8F0; font-family: monospace; }
  th { background: #EDF2F7; font-family: sans-serif; font-size: 12px; }
  .digest { background: #F7FAFC; border: 1px solid #E2E8F0; padding: 12px; border-radius: 8px; font-family: monospace; font-size: 11px; word-break: break-all; margin-top: 16px; }
  .chart-card { border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px; margin-top: 16px; page-break-inside: avoid; }
  .chart-card h3 { margin: 0; font-size: 16px; }
  .chart-sub { font-size: 12px; color: #627D98; margin-bottom: 10px; }
  .chart-img { max-width: 100%; height: auto; display: block; border: 1px solid #EDF2F7; border-radius: 6px; margin-bottom: 12px; }
  .chart-copy p { margin: 6px 0; font-size: 13px; color: #334E68; }
  .stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin: 10px 0; }
  .stat-chip { background: #F7FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: 8px 10px; display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
  .stat-label { color: #627D98; }
  .stat-val { font-family: monospace; color: #102A43; }
  .steps-list { margin: 6px 0 0; padding-left: 18px; font-size: 12.5px; color: #334E68; }
</style></head><body>
  <h1>DecisionOS Executive Decision Report</h1>
  <div class="meta">Dataset: ${escHtml(datasetName)} · Rows: ${rowCount.toLocaleString()} · Calculation: ${escHtml(calculationVersion)} · Generated: ${new Date().toISOString()}</div>
  <div class="grid">
    <div class="box"><div class="box-label">Top Alternative</div><div class="box-val">${escHtml(scoreResult?.winner?.alternative || 'N/A')}</div></div>
    <div class="box"><div class="box-label">Decision Confidence</div><div class="box-val">${confidence ? `${confidence.overallPct}%` : 'N/A'}</div></div>
    <div class="box"><div class="box-label">Model Accuracy</div><div class="box-val">${prediction?.modelAccuracyPct != null ? `${prediction.modelAccuracyPct}%` : 'N/A'}</div></div>
  </div>
  <h2>Deterministic MCDA Ranking (${escHtml(scoreResult?.method.toUpperCase() || 'TOPSIS')})</h2>
  <table><thead><tr><th>Rank</th><th>Alternative</th><th>Score</th><th>Rank-#1 Prob</th><th>MC Range</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No ranking computed yet.</td></tr>'}</tbody></table>
  ${prediction ? `<h2 style="margin-top:24px;">Predictive Validation</h2><p style="font-size:13px;">Target: <strong>${escHtml(prediction.targetColumn || 'N/A')}</strong> · Method: ${escHtml(prediction.method)} · Status: <strong>${escHtml(prediction.status)}</strong> · Predicted: <code>${escHtml(prediction.predictedValue ?? 'N/A')}</code> · Fit: <code>${prediction.rSquared != null ? `${Math.round(prediction.rSquared * 100)}%` : 'N/A'}</code> · MAE: <code>${escHtml(prediction.mae ?? 'N/A')}</code> · RMSE: <code>${escHtml(prediction.rmse ?? 'N/A')}</code> · MAPE: <code>${prediction.mape != null ? `${prediction.mape}%` : 'N/A'}</code></p>` : ''}
  ${latestContract ? `<div class="digest"><strong>Sealed Decision Contract (${escHtml(latestContract.id)})</strong><br/>Status: Approved Decision · Approver: ${escHtml(latestContract.payload.approverName)}<br/>SHA-256: ${escHtml(latestContract.sha256)}</div>` : '<div class="digest">Status: Recommendation (not yet sealed with human SHA-256 approval)</div>'}
  ${chartsHtml}
</body></html>`;
}

export interface UniversalZipItem {
  id: string;
  label: string;
  folder: string;
  type: 'svg-png' | 'csv' | 'json' | 'html' | 'text' | 'md';
  getSvg?: () => SVGSVGElement | null;
  subtitle?: string;
  content?: string;
}

export async function exportUniversalZip(
  zipFilename: string,
  items: UniversalZipItem[],
  footer: string,
  onProgress?: (pct: number, currentLabel: string) => void
): Promise<{ fileCount: number; byteSize: number }> {
  const zip = new JSZip();
  let done = 0;

  for (const item of items) {
    onProgress?.(Math.round((done / Math.max(1, items.length)) * 100), item.label);
    const safeName = item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || item.id;
    if (item.type === 'svg-png' && item.getSvg) {
      const svg = item.getSvg();
      if (svg) {
        const blob = await svgElementToPngBlob(svg, { title: item.label, subtitle: item.subtitle, footer, scale: 2 });
        zip.file(`${item.folder}/${safeName}.png`, blob);
      }
    } else if (item.content !== undefined) {
      const ext =
        item.type === 'csv'
          ? 'csv'
          : item.type === 'json'
          ? 'json'
          : item.type === 'html'
          ? 'html'
          : item.type === 'md'
          ? 'md'
          : 'txt';
      zip.file(`${item.folder}/${safeName}.${ext}`, item.content);
    }
    done++;
  }

  onProgress?.(98, 'Compressing archive…');
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100, 'Complete');
  triggerDownloadBlob(zipBlob, zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`);
  return { fileCount: Object.keys(zip.files).length, byteSize: zipBlob.size };
}
