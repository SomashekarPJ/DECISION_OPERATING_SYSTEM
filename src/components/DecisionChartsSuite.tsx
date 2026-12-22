import React, { useMemo, useRef } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useDecisionOs } from '../services/decisionOsStore.tsx';
import { exportChartAsCsv, exportChartAsPng, exportChartAsSvg } from '../services/chartExport.ts';

const PALETTE = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E', '#A78BFA', '#FB923C', '#9AA6B8'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#171C24',
  border: '1px solid #323C4C',
  borderRadius: '4px',
  fontSize: '11px',
  fontFamily: '"IBM Plex Mono", monospace',
  color: '#EEF2F7',
};

const AXIS_TICK = {
  fill: '#9AA6B8',
  fontSize: 10,
  fontFamily: '"IBM Plex Mono", monospace',
};

interface ExportableCardProps {
  title: string;
  subtitle: string;
  rows: Record<string, unknown>[];
  missionId: string | null;
  calculationVersion: string;
  confidencePct: number | null;
  accuracyPct: number | null;
  footerLeft: string;
  footerRight?: string;
  children: React.ReactNode;
}

const ExportableDecisionCard: React.FC<ExportableCardProps> = ({
  title,
  subtitle,
  rows,
  missionId,
  calculationVersion,
  confidencePct,
  accuracyPct,
  footerLeft,
  footerRight,
  children,
}) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const meta = {
    title,
    subtitle,
    missionId,
    calculationVersion,
    confidencePct,
    accuracyPct,
  };

  return (
    <section
      aria-label={title}
      className="rounded-[6px] border border-hairline bg-panel flex flex-col hover:border-hairline-strong transition-colors"
    >
      <header className="flex items-start justify-between gap-3 px-4 py-3 border-b border-hairline">
        <div className="min-w-0">
          <h3 className="font-display text-[14px] font-semibold text-ink-primary truncate">{title}</h3>
          <div className="mt-1 font-mono text-[11px] text-ink-secondary truncate">{subtitle}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Download chart as 2x PNG"
            aria-label={`Download ${title} as PNG`}
            onClick={() => void exportChartAsPng(bodyRef.current, meta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            PNG
          </button>
          <button
            type="button"
            title="Download chart as SVG"
            aria-label={`Download ${title} as SVG`}
            onClick={() => exportChartAsSvg(bodyRef.current, meta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            SVG
          </button>
          <button
            type="button"
            title="Download underlying data as CSV"
            aria-label={`Download ${title} as CSV`}
            onClick={() => exportChartAsCsv(rows, meta)}
            className="h-7 rounded-[4px] border border-hairline bg-elevated px-1.5 font-mono text-[10px] text-ink-secondary hover:text-ink-primary hover:border-hairline-strong cursor-pointer transition-colors"
          >
            CSV
          </button>
        </div>
      </header>
      <div ref={bodyRef} className="p-4 flex-1">
        {children}
      </div>
      <footer className="px-4 py-2 border-t border-hairline flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-secondary tabular-nums">
        <span>{footerLeft}</span>
        {footerRight && <span>{footerRight}</span>}
      </footer>
    </section>
  );
};

export const DecisionChartsSuite: React.FC = () => {
  const {
    scoreResult,
    predictionReport,
    confidenceBreakdown,
    compactProfile,
    mission,
    calculationVersion,
  } = useDecisionOs();

  const rankingData = useMemo(() => {
    if (!scoreResult) return [];
    return scoreResult.ranking.slice(0, 10).map((r) => ({
      alternative: r.alternative.length > 18 ? `${r.alternative.slice(0, 16)}…` : r.alternative,
      fullName: r.alternative,
      score: r.activeScore,
      topsis: r.topsisScore,
      wsm: r.wsmScore,
      rank: r.rank,
      mcRank1Pct: r.rank1ProbabilityPct,
    }));
  }, [scoreResult]);

  const contribData = useMemo(() => {
    if (!scoreResult) return [];
    return scoreResult.ranking.slice(0, 8).map((r) => {
      const row: Record<string, string | number> = {
        alternative: r.alternative.length > 14 ? `${r.alternative.slice(0, 12)}…` : r.alternative,
        total: r.activeScore,
      };
      for (const c of scoreResult.criteria) {
        row[c.columnName] = r.contributions[c.columnName] ?? 0;
      }
      return row;
    });
  }, [scoreResult]);

  const radarData = useMemo(() => {
    if (!scoreResult) return { alts: [] as string[], rows: [] as Record<string, string | number>[] };
    const topAlts = scoreResult.ranking.slice(0, 4);
    const rows = scoreResult.criteria.map((c) => {
      const row: Record<string, string | number> = {
        criterion: c.columnName.length > 14 ? `${c.columnName.slice(0, 12)}…` : c.columnName,
      };
      for (const alt of topAlts) {
        row[alt.alternative] = Math.round((alt.normalizedValues[c.columnName] ?? 0) * 100);
      }
      return row;
    });
    return { alts: topAlts.map((a) => a.alternative), rows };
  }, [scoreResult]);

  const weightsData = useMemo(() => {
    if (!scoreResult) return [];
    return scoreResult.criteria.map((c) => ({
      criterion: c.columnName.length > 16 ? `${c.columnName.slice(0, 14)}…` : c.columnName,
      columnName: c.columnName,
      direction: c.direction,
      activePct: Math.round(c.weight * 1000) / 10,
      entropyPct: Math.round(c.entropyWeight * 1000) / 10,
    }));
  }, [scoreResult]);

  const sensitivityData = useMemo(() => {
    if (!scoreResult) return [];
    const byCrit = new Map<string, { label: string; negDelta: number; posDelta: number; flipped: boolean }>();
    for (const s of scoreResult.sensitivity) {
      const entry = byCrit.get(s.columnName) || { label: s.columnName, negDelta: 0, posDelta: 0, flipped: false };
      if (s.deltaPct < 0 && Math.abs(s.topScoreDelta) >= Math.abs(entry.negDelta)) {
        entry.negDelta = s.topScoreDelta;
      }
      if (s.deltaPct > 0 && Math.abs(s.topScoreDelta) >= Math.abs(entry.posDelta)) {
        entry.posDelta = s.topScoreDelta;
      }
      if (s.winnerChanged) entry.flipped = true;
      byCrit.set(s.columnName, entry);
    }
    return Array.from(byCrit.values()).sort(
      (a, b) =>
        Math.max(Math.abs(b.negDelta), Math.abs(b.posDelta)) -
        Math.max(Math.abs(a.negDelta), Math.abs(a.posDelta))
    );
  }, [scoreResult]);

  const mcRankData = useMemo(() => {
    if (!scoreResult) return { ranks: [] as string[], rows: [] as Record<string, string | number>[] };
    const topAlts = scoreResult.ranking.slice(0, 8);
    const maxRank = Math.min(4, Math.max(1, topAlts.length));
    const ranks = Array.from({ length: maxRank }, (_, i) => `Rank #${i + 1}`);
    const rows = topAlts.map((r) => {
      const row: Record<string, string | number> = {
        alternative: r.alternative.length > 14 ? `${r.alternative.slice(0, 12)}…` : r.alternative,
      };
      for (let i = 0; i < maxRank; i++) {
        row[`Rank #${i + 1}`] = r.rankProbabilitiesPct[i] ?? 0;
      }
      return row;
    });
    return { ranks, rows };
  }, [scoreResult]);

  const diagnosticData = useMemo(() => {
    const rows: { metric: string; score: number; status: string }[] = [];
    if (confidenceBreakdown) {
      rows.push({
        metric: 'Decision Confidence',
        score: confidenceBreakdown.overallPct,
        status: confidenceBreakdown.overallPct >= 75 ? 'pass' : confidenceBreakdown.overallPct >= 50 ? 'warn' : 'crit',
      });
      rows.push({
        metric: 'MC Stability (#1)',
        score: confidenceBreakdown.stabilityComponentPct,
        status: confidenceBreakdown.stabilityComponentPct >= 75 ? 'pass' : confidenceBreakdown.stabilityComponentPct >= 50 ? 'warn' : 'crit',
      });
    }
    if (compactProfile) {
      rows.push({
        metric: 'Data Quality',
        score: compactProfile.dataQualityScore,
        status: compactProfile.dataQualityScore >= 85 ? 'pass' : compactProfile.dataQualityScore >= 65 ? 'warn' : 'crit',
      });
    }
    if (predictionReport && predictionReport.modelAccuracyPct !== null) {
      rows.push({
        metric: 'Model Accuracy',
        score: predictionReport.modelAccuracyPct,
        status: predictionReport.modelAccuracyPct >= 75 ? 'pass' : predictionReport.modelAccuracyPct >= 55 ? 'warn' : 'crit',
      });
    }
    return rows;
  }, [confidenceBreakdown, compactProfile, predictionReport]);

  if (!scoreResult || scoreResult.ranking.length === 0) return null;

  const common = {
    missionId: mission.missionId,
    calculationVersion,
    confidencePct: confidenceBreakdown?.overallPct ?? null,
    accuracyPct: predictionReport?.modelAccuracyPct ?? null,
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
          Decision Intelligence &amp; Optimization Suite (7 views) · {scoreResult.method.toUpperCase()} · {calculationVersion}
        </div>
        <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
          Cohort: {scoreResult.cohortColumn} · {scoreResult.ranking.length} alternatives · {scoreResult.monteCarlo.iterations.toLocaleString()} MC runs
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. TOPSIS / WSM Ranking Bar */}
        <ExportableDecisionCard
          {...common}
          title={`${scoreResult.method.toUpperCase()} Final Alternative Ranking`}
          subtitle={`Winner: ${scoreResult.winner?.alternative ?? '—'} (${scoreResult.winner?.activeScore ?? 0}) · Margin vs #2: ${scoreResult.marginVsRunnerUp}`}
          rows={rankingData}
          footerLeft={`Method: ${scoreResult.method.toUpperCase()} · Seed ${scoreResult.monteCarlo.seed}`}
          footerRight="Deterministic score (0–1)"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rankingData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 1]} tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                <YAxis type="category" dataKey="alternative" width={108} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="score" name={`${scoreResult.method.toUpperCase()} Score`} radius={[0, 2, 2, 0]} isAnimationActive={false}>
                  {rankingData.map((r, idx) => (
                    <Cell key={r.fullName} fill={idx === 0 ? '#10B981' : '#38BDF8'} fillOpacity={idx === 0 ? 0.95 : 0.72} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 2. Criterion Contribution Stacked Bar */}
        <ExportableDecisionCard
          {...common}
          title="Weighted Criterion Contribution Breakdown"
          subtitle="Weighted normalized contribution of each criterion per alternative"
          rows={contribData}
          footerLeft={`${scoreResult.criteria.length} active criteria · weights sum = 1.00`}
          footerRight="Stacked additive impact"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={contribData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="alternative" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={38} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} />
                {scoreResult.criteria.map((c, idx) => (
                  <Bar key={c.id} dataKey={c.columnName} stackId="contrib" fill={PALETTE[idx % PALETTE.length]} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 3. Normalized Alternative Profile Radar */}
        <ExportableDecisionCard
          {...common}
          title="Normalized Alternative Profile Radar"
          subtitle="Top alternatives compared on benefit-aligned 0–100% scale"
          rows={radarData.rows}
          footerLeft={`Top ${radarData.alts.length} alternatives`}
          footerRight="Higher % = more favorable"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData.rows}>
                <PolarGrid stroke="#232A35" />
                <PolarAngleAxis dataKey="criterion" tick={{ fill: '#9AA6B8', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fill: '#6E7B90', fontSize: 9 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} />
                {radarData.alts.map((altName, idx) => (
                  <Radar
                    key={altName}
                    name={altName}
                    dataKey={altName}
                    stroke={PALETTE[idx % PALETTE.length]}
                    fill={PALETTE[idx % PALETTE.length]}
                    fillOpacity={idx === 0 ? 0.2 : 0.08}
                    isAnimationActive={false}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 4. Shannon Entropy vs Active Weights */}
        <ExportableDecisionCard
          {...common}
          title="Shannon Entropy vs. Active Weights"
          subtitle="Objective information-entropy baseline vs. active scoring weights (%)"
          rows={weightsData}
          footerLeft="Normalized to 100%"
          footerRight="Active vs Entropy"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weightsData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="criterion" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={38} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: unknown) => [`${v}%`, '']} />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} />
                <Bar dataKey="entropyPct" name="Shannon Entropy %" fill="#6E7B90" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="activePct" name="Active Weight %" fill="#38BDF8" radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 5. Sensitivity Tornado Chart */}
        <ExportableDecisionCard
          {...common}
          title="Weight Sensitivity Tornado (±10/20/50%)"
          subtitle="Max top-winner score shift under single-criterion weight sweeps"
          rows={sensitivityData}
          footerLeft={`${scoreResult.sensitivity.filter((s) => s.winnerChanged).length} rank-reversal trigger(s)`}
          footerRight="Zero line = baseline"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sensitivityData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                <YAxis type="category" dataKey="label" width={108} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <ReferenceLine x={0} stroke="#6E7B90" />
                <Bar dataKey="negDelta" name="Weight −Δ" fill="#F43F5E" isAnimationActive={false} />
                <Bar dataKey="posDelta" name="Weight +Δ" fill="#10B981" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 6. Monte Carlo Rank Stability */}
        <ExportableDecisionCard
          {...common}
          title="Monte Carlo Rank Stability Distribution"
          subtitle={`P(Rank = #1..#${mcRankData.ranks.length}) across ${scoreResult.monteCarlo.iterations.toLocaleString()} ±45% weight perturbations`}
          rows={mcRankData.rows}
          footerLeft={`Winner #1 stability: ${scoreResult.monteCarlo.winnerStabilityPct}% · ${scoreResult.monteCarlo.durationMs}ms`}
          footerRight="Stacked probability %"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mcRankData.rows} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#232A35" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="alternative" tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={AXIS_TICK} axisLine={false} tickLine={false} width={38} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: unknown) => [`${v}%`, '']} />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} />
                {mcRankData.ranks.map((rk, idx) => (
                  <Bar key={rk} dataKey={rk} stackId="mc" fill={idx === 0 ? '#10B981' : idx === 1 ? '#38BDF8' : idx === 2 ? '#F59E0B' : '#6E7B90'} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ExportableDecisionCard>

        {/* 7. Confidence & Accuracy Diagnostic Bullet */}
        <div className="lg:col-span-2">
          <ExportableDecisionCard
            {...common}
            title="Decision Confidence, Quality & Predictive Accuracy Diagnostic"
            subtitle={confidenceBreakdown?.formulaText || 'Composite confidence diagnostics'}
            rows={diagnosticData}
            footerLeft={`State: ${confidenceBreakdown?.stateBadge ?? 'Recommendation'} · Prediction: ${predictionReport?.status ?? 'N/A'}`}
            footerRight="Target line: 75%"
          >
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={diagnosticData} layout="vertical" margin={{ top: 4, right: 24, left: 12, bottom: 4 }}>
                  <CartesianGrid stroke="#232A35" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={AXIS_TICK} axisLine={{ stroke: '#232A35' }} tickLine={false} tickFormatter={(v) => `${v}%`} />
                  <YAxis type="category" dataKey="metric" width={140} tick={{ fill: '#EEF2F7', fontSize: 10, fontFamily: '"IBM Plex Mono", monospace' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: unknown) => [`${v}%`, 'Score']} />
                  <ReferenceLine x={75} stroke="#10B981" strokeDasharray="4 4" label={{ value: '75%', position: 'top', fill: '#10B981', fontSize: 9, fontFamily: '"IBM Plex Mono", monospace' }} />
                  <Bar dataKey="score" name="Score %" radius={[0, 2, 2, 0]} isAnimationActive={false}>
                    {diagnosticData.map((d) => (
                      <Cell key={d.metric} fill={d.status === 'pass' ? '#10B981' : d.status === 'warn' ? '#F59E0B' : '#F43F5E'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ExportableDecisionCard>
        </div>
      </div>
    </div>
  );
};
