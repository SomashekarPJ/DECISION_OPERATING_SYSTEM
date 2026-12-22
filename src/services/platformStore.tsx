import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AuditEntry,
  DatasetEntity,
  DecisionActionType,
  DecisionRecord,
  DecisionTransition,
  OperationalRecord,
  PlatformState,
  PolicyConfig,
  RiskStatus,
  SharedFilters,
  SimulationRun,
  WorkflowState,
} from '../types/decisionPlatform.ts';
import { createSeedState } from '../data/seedPlatformData.ts';
import {
  computeMetricsFromDecisions,
  evaluateDataset,
  evaluateRecord,
  validatePolicy,
} from './scoringEngine.ts';

const STORAGE_KEY = 'decision_os_di_platform_v1';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

function loadInitialState(): PlatformState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as PlatformState;
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.datasets) &&
      Array.isArray(parsed.records) &&
      Array.isArray(parsed.runs) &&
      Array.isArray(parsed.decisions) &&
      Array.isArray(parsed.auditLog) &&
      parsed.policy &&
      parsed.datasets.length > 0
    ) {
      return parsed;
    }
  } catch {
    // Fall back to clean seed state if localStorage is unavailable or corrupt
  }
  return createSeedState();
}

export interface TransitionPayload {
  decisionId: string;
  actionType: Exclude<DecisionActionType, 'created'>;
  targetStatus?: RiskStatus;
  reason: string;
}

export interface CommitRunResult {
  ok: boolean;
  error?: string;
  run?: SimulationRun;
}

export interface PlatformContextValue {
  state: PlatformState;
  filters: SharedFilters;
  setFilters: React.Dispatch<React.SetStateAction<SharedFilters>>;
  resetFilters: () => void;

  // Derived active slice (single source of truth)
  activeDataset: DatasetEntity | undefined;
  activeDatasetRecords: OperationalRecord[];
  activeDatasetRuns: SimulationRun[];
  latestRunForActiveDataset: SimulationRun | undefined;
  activeRunDecisions: DecisionRecord[];
  filteredDecisions: DecisionRecord[];
  overviewMetrics: ReturnType<typeof computeMetricsFromDecisions>;

  // Shared selection drawer
  selectedDecisionId: string | null;
  selectedDecision: DecisionRecord | null;
  openDecisionDrawer: (decisionId: string) => void;
  closeDecisionDrawer: () => void;

  // Closed-loop mutations (all persisted to localStorage + audited)
  setActiveDataset: (datasetId: string) => void;
  setActiveRun: (runId: string) => void;
  updatePolicy: (policy: PolicyConfig) => { ok: boolean; errors?: string[] };
  commitSimulationRun: (name: string, note: string, policy: PolicyConfig) => CommitRunResult;
  transitionDecision: (payload: TransitionPayload) => { ok: boolean; error?: string };
  ingestDataset: (
    meta: { name: string; domain: DatasetEntity['domain']; description: string; columnNames: string[] },
    newRecords: Omit<OperationalRecord, 'id' | 'datasetId'>[]
  ) => { ok: boolean; error?: string; datasetId?: string; runId?: string };
  addSingleRecord: (record: Omit<OperationalRecord, 'id' | 'datasetId'>) => { ok: boolean; error?: string; decisionId?: string };
  deleteDataset: (datasetId: string) => { ok: boolean; error?: string };
  resetToBaseline: () => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export const PlatformProvider: React.FC<{
  children: React.ReactNode;
  onNotify?: (title: string, message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}> = ({ children, onNotify }) => {
  const [initialBoot] = useState<{ state: PlatformState; filters: SharedFilters }>(() => {
    const initial = loadInitialState();
    const datasetRuns = initial.runs
      .filter((r) => r.datasetId === initial.activeDatasetId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      state: initial,
      filters: {
        datasetId: initial.activeDatasetId,
        search: '',
        status: 'all',
        workflowState: 'all',
        category: 'all',
        owner: 'all',
        period: 'all',
        runId: datasetRuns[0]?.id || '',
      },
    };
  });

  const [state, setState] = useState<PlatformState>(initialBoot.state);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);

  // Initialize filters synchronized to active dataset's latest run
  const [filters, setFilters] = useState<SharedFilters>(initialBoot.filters);

  // Persist every state change across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceptions gracefully
    }
  }, [state]);

  const notify = useCallback(
    (title: string, message: string, type: 'success' | 'warning' | 'info' | 'error' = 'info') => {
      if (onNotify) onNotify(title, message, type);
    },
    [onNotify]
  );

  const activeDataset = useMemo(
    () => state.datasets.find((d) => d.id === state.activeDatasetId) || state.datasets[0],
    [state.datasets, state.activeDatasetId]
  );

  const activeDatasetRecords = useMemo(
    () => state.records.filter((r) => r.datasetId === (activeDataset?.id || '')),
    [state.records, activeDataset?.id]
  );

  const activeDatasetRuns = useMemo(
    () =>
      state.runs
        .filter((r) => r.datasetId === (activeDataset?.id || ''))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.runs, activeDataset?.id]
  );

  const latestRunForActiveDataset = activeDatasetRuns[0];

  // Guarantee filters.runId stays valid when switching datasets or resetting
  const effectiveRunId = useMemo(() => {
    if (filters.runId && activeDatasetRuns.some((r) => r.id === filters.runId)) {
      return filters.runId;
    }
    return latestRunForActiveDataset?.id || '';
  }, [filters.runId, activeDatasetRuns, latestRunForActiveDataset?.id]);

  const activeRunDecisions = useMemo(
    () =>
      state.decisions.filter(
        (d) => d.datasetId === (activeDataset?.id || '') && (effectiveRunId ? d.runId === effectiveRunId : true)
      ),
    [state.decisions, activeDataset?.id, effectiveRunId]
  );

  const filteredDecisions = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return activeRunDecisions.filter((d) => {
      if (filters.status !== 'all' && d.effectiveStatus !== filters.status) return false;
      if (filters.workflowState !== 'all' && d.workflowState !== filters.workflowState) return false;
      if (filters.category !== 'all' && d.category !== filters.category) return false;
      if (filters.owner !== 'all' && d.owner !== filters.owner) return false;
      if (filters.period !== 'all' && d.period !== filters.period) return false;
      if (q) {
        const hay = `${d.id} ${d.recordId} ${d.recordTitle} ${d.category} ${d.owner} ${d.region} ${d.period} ${d.primaryDriver} ${d.workflowState}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeRunDecisions, filters]);

  const overviewMetrics = useMemo(
    () => computeMetricsFromDecisions(activeRunDecisions),
    [activeRunDecisions]
  );

  const selectedDecision = useMemo(
    () => state.decisions.find((d) => d.id === selectedDecisionId) || null,
    [state.decisions, selectedDecisionId]
  );

  const openDecisionDrawer = useCallback((decisionId: string) => {
    setSelectedDecisionId(decisionId);
  }, []);

  const closeDecisionDrawer = useCallback(() => {
    setSelectedDecisionId(null);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      search: '',
      status: 'all',
      workflowState: 'all',
      category: 'all',
      owner: 'all',
      period: 'all',
    }));
  }, []);

  const setActiveDataset = useCallback(
    (datasetId: string) => {
      if (!state.datasets.some((d) => d.id === datasetId)) return;
      const dsRuns = state.runs
        .filter((r) => r.datasetId === datasetId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setState((prev) => ({
        ...prev,
        activeDatasetId: datasetId,
      }));
      setFilters({
        datasetId,
        search: '',
        status: 'all',
        workflowState: 'all',
        category: 'all',
        owner: 'all',
        period: 'all',
        runId: dsRuns[0]?.id || '',
      });
    },
    [state.datasets, state.runs]
  );

  const setActiveRun = useCallback((runId: string) => {
    setFilters((prev) => ({
      ...prev,
      runId,
    }));
  }, []);

  const updatePolicy = useCallback(
    (nextPolicy: PolicyConfig): { ok: boolean; errors?: string[] } => {
      const errors = validatePolicy(nextPolicy);
      if (errors.length > 0) {
        return { ok: false, errors };
      }
      const now = new Date().toISOString();
      setState((prev) => {
        const prevPolicy = prev.policy;
        const updatedPolicy: PolicyConfig = {
          ...nextPolicy,
          weights: { ...nextPolicy.weights },
          updatedAt: now,
          updatedBy: prev.operatorName,
        };
        const entry: AuditEntry = {
          id: genId('AUD'),
          timestamp: now,
          actor: prev.operatorName,
          entityType: 'policy',
          entityId: updatedPolicy.id,
          action: 'POLICY_UPDATED',
          summary: `Updated ${updatedPolicy.name} thresholds`,
          details: `SLA >= ${updatedPolicy.slaTargetPct}%, Max Res <= ${updatedPolicy.maxResolutionHrs}h, Min CSAT >= ${updatedPolicy.minSatisfactionScore}, Backlog <= ${updatedPolicy.backlogCriticalPct}%, Cutoffs ${updatedPolicy.riskThresholdWarning}/${updatedPolicy.riskThresholdCritical}.`,
          previousValue: `SLA ${prevPolicy.slaTargetPct}% / Res ${prevPolicy.maxResolutionHrs}h / CSAT ${prevPolicy.minSatisfactionScore}`,
          nextValue: `SLA ${updatedPolicy.slaTargetPct}% / Res ${updatedPolicy.maxResolutionHrs}h / CSAT ${updatedPolicy.minSatisfactionScore}`,
        };
        return {
          ...prev,
          policy: updatedPolicy,
          auditLog: [entry, ...prev.auditLog],
          lastUpdatedAt: now,
        };
      });
      notify('Policy Saved', 'Thresholds saved. Commit a simulation run to generate updated decisions.', 'success');
      return { ok: true };
    },
    [notify]
  );

  const commitSimulationRun = useCallback(
    (name: string, note: string, candidatePolicy: PolicyConfig): CommitRunResult => {
      const errors = validatePolicy(candidatePolicy);
      if (errors.length > 0) {
        return { ok: false, error: errors[0] };
      }
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Run name is required.' };
      }

      const dsId = activeDataset?.id;
      const dsRecords = state.records.filter((r) => r.datasetId === dsId);
      if (!dsId || dsRecords.length === 0) {
        return { ok: false, error: 'Active dataset contains no records to score.' };
      }

      const now = new Date().toISOString();
      const nextNum = String(state.runs.length + 1).padStart(3, '0');
      const runId = `RUN-2026-${nextNum}`;
      const policySnapshot: PolicyConfig = {
        ...candidatePolicy,
        weights: { ...candidatePolicy.weights },
        updatedAt: now,
        updatedBy: state.operatorName,
      };

      const { evaluations, summary } = evaluateDataset(dsRecords, policySnapshot);

      const newDecisions: DecisionRecord[] = dsRecords.map((rec, idx) => {
        const ev = evaluations[idx];
        const decId = `DEC-${nextNum}-${rec.id.replace(/[^0-9A-Z]/gi, '').slice(-4)}-${idx}`;
        return {
          id: decId,
          runId,
          datasetId: rec.datasetId,
          recordId: rec.id,
          recordTitle: rec.title,
          category: rec.category,
          priority: rec.priority,
          owner: rec.owner,
          region: rec.region,
          period: rec.period,
          volumeCreated: rec.volumeCreated,
          volumeClosed: rec.volumeClosed,
          backlogCount: ev.backlogCount,
          backlogRatioPct: ev.backlogRatioPct,
          slaCompliancePct: rec.slaCompliancePct,
          resolutionHrs: rec.resolutionHrs,
          satisfactionScore: rec.satisfactionScore,
          unitCostUsd: rec.unitCostUsd,
          policySnapshot,
          computedStatus: ev.status,
          effectiveStatus: ev.status,
          riskScore: ev.riskScore,
          confidence: ev.confidence,
          confidenceDrivers: ev.confidenceDrivers,
          primaryDriver: ev.primaryDriver,
          recommendedAction: ev.recommendedAction,
          breaches: ev.breaches,
          components: ev.components,
          workflowState: 'open',
          createdAt: now,
          updatedAt: now,
          history: [
            {
              id: genId('TR'),
              timestamp: now,
              actor: 'Scoring Engine',
              actionType: 'created',
              fromState: null,
              toState: 'open',
              fromStatus: ev.status,
              toStatus: ev.status,
              reason: `Scored in ${runId} (${trimmedName}) under SLA>=${policySnapshot.slaTargetPct}%, Res<=${policySnapshot.maxResolutionHrs}h, CSAT>=${policySnapshot.minSatisfactionScore}.`,
            },
          ],
        };
      });

      const newRun: SimulationRun = {
        id: runId,
        name: trimmedName,
        datasetId: dsId,
        policySnapshot,
        createdAt: now,
        createdBy: state.operatorName,
        note: note.trim() || `Policy simulation committed with ${dsRecords.length} evaluated records.`,
        summary,
        decisionIds: newDecisions.map((d) => d.id),
      };

      const auditEntry: AuditEntry = {
        id: genId('AUD'),
        timestamp: now,
        actor: state.operatorName,
        entityType: 'run',
        entityId: runId,
        action: 'SIMULATION_COMMITTED',
        summary: `Committed ${runId}: ${trimmedName}`,
        details: `${summary.passingCount} passing · ${summary.warningCount} warning · ${summary.criticalCount} critical · Avg risk ${summary.avgRiskScore} · SLA target ${policySnapshot.slaTargetPct}%.`,
        nextValue: `Compliance ${summary.complianceRatePct}% (${summary.criticalCount} critical)`,
      };

      setState((prev) => ({
        ...prev,
        policy: policySnapshot,
        runs: [newRun, ...prev.runs],
        decisions: [...newDecisions, ...prev.decisions],
        auditLog: [auditEntry, ...prev.auditLog],
        lastUpdatedAt: now,
      }));

      setFilters((prev) => ({
        ...prev,
        datasetId: dsId,
        runId,
        status: 'all',
        workflowState: 'all',
        category: 'all',
        owner: 'all',
        period: 'all',
      }));

      notify(
        'Simulation Run Committed',
        `${runId} generated ${newDecisions.length} decision records (${summary.criticalCount} critical). Overview updated.`,
        'success'
      );

      return { ok: true, run: newRun };
    },
    [activeDataset?.id, state.records, state.runs.length, state.operatorName, notify]
  );

  const transitionDecision = useCallback(
    ({ decisionId, actionType, targetStatus, reason }: TransitionPayload): { ok: boolean; error?: string } => {
      const cleanReason = reason.trim();
      if (actionType === 'overridden' && cleanReason.length < 8) {
        return { ok: false, error: 'Manual override requires a reason note (minimum 8 characters).' };
      }
      if ((actionType === 'resolved' || actionType === 'escalated' || actionType === 'flagged') && cleanReason.length < 4) {
        return { ok: false, error: 'Please provide a brief reason note for the audit record.' };
      }

      const target = state.decisions.find((d) => d.id === decisionId);
      if (!target) {
        return { ok: false, error: 'Decision record not found.' };
      }

      const now = new Date().toISOString();
      const nextStateMap: Record<Exclude<DecisionActionType, 'created'>, WorkflowState> = {
        approved: 'approved',
        overridden: 'overridden',
        flagged: 'flagged',
        escalated: 'escalated',
        resolved: 'resolved',
        reopened: 'open',
      };
      const toState = nextStateMap[actionType];
      const toStatus: RiskStatus =
        actionType === 'overridden'
          ? targetStatus || target.effectiveStatus
          : actionType === 'resolved'
            ? 'passing'
            : actionType === 'reopened'
              ? target.computedStatus
              : target.effectiveStatus;

      const finalReason =
        cleanReason ||
        (actionType === 'approved'
          ? `Approved computed ${target.computedStatus} classification and recommended action.`
          : `Transitioned to ${toState}.`);

      const transition: DecisionTransition = {
        id: genId('TR'),
        timestamp: now,
        actor: state.operatorName,
        actionType,
        fromState: target.workflowState,
        toState,
        fromStatus: target.effectiveStatus,
        toStatus,
        reason: finalReason,
      };

      const auditEntry: AuditEntry = {
        id: genId('AUD'),
        timestamp: now,
        actor: state.operatorName,
        entityType: 'decision',
        entityId: target.id,
        action: `DECISION_${actionType.toUpperCase()}`,
        summary: `${actionType[0].toUpperCase()}${actionType.slice(1)} ${target.recordTitle}`,
        details: finalReason,
        previousValue: `${target.workflowState} (${target.effectiveStatus})`,
        nextValue: `${toState} (${toStatus})`,
      };

      setState((prev) => ({
        ...prev,
        decisions: prev.decisions.map((d) =>
          d.id === decisionId
            ? {
                ...d,
                workflowState: toState,
                effectiveStatus: toStatus,
                overrideReason:
                  actionType === 'overridden' || actionType === 'resolved'
                    ? finalReason
                    : actionType === 'reopened'
                      ? undefined
                      : d.overrideReason,
                updatedAt: now,
                history: [...d.history, transition],
              }
            : d
        ),
        auditLog: [auditEntry, ...prev.auditLog],
        lastUpdatedAt: now,
      }));

      notify(
        `Decision ${actionType[0].toUpperCase()}${actionType.slice(1)}`,
        `${target.recordId} is now ${toState} (${toStatus}). Audit ledger updated.`,
        actionType === 'escalated' || actionType === 'flagged' ? 'warning' : 'success'
      );

      return { ok: true };
    },
    [state.decisions, state.operatorName, notify]
  );

  const ingestDataset = useCallback(
    (
      meta: { name: string; domain: DatasetEntity['domain']; description: string; columnNames: string[] },
      rawRecords: Omit<OperationalRecord, 'id' | 'datasetId'>[]
    ) => {
      const cleanName = meta.name.trim();
      if (!cleanName) return { ok: false, error: 'Dataset name is required.' };
      if (rawRecords.length === 0) return { ok: false, error: 'No valid records found to ingest.' };

      const now = new Date().toISOString();
      const datasetId = genId('DS');
      const runNum = String(state.runs.length + 1).padStart(3, '0');
      const runId = `RUN-2026-${runNum}`;

      const newDataset: DatasetEntity = {
        id: datasetId,
        name: cleanName,
        domain: meta.domain,
        description: meta.description.trim() || `Uploaded dataset containing ${rawRecords.length} operational records.`,
        sourceType: 'uploaded',
        importedAt: now,
        columnNames: meta.columnNames,
      };

      const materializedRecords: OperationalRecord[] = rawRecords.map((r, i) => ({
        ...r,
        id: `REC-${runNum}-${String(i + 1).padStart(3, '0')}`,
        datasetId,
      }));

      const policySnapshot: PolicyConfig = {
        ...state.policy,
        weights: { ...state.policy.weights },
      };
      const { evaluations, summary } = evaluateDataset(materializedRecords, policySnapshot);

      const newDecisions: DecisionRecord[] = materializedRecords.map((rec, idx) => {
        const ev = evaluations[idx];
        const decId = `DEC-${runNum}-${String(idx + 1).padStart(3, '0')}`;
        return {
          id: decId,
          runId,
          datasetId,
          recordId: rec.id,
          recordTitle: rec.title,
          category: rec.category,
          priority: rec.priority,
          owner: rec.owner,
          region: rec.region,
          period: rec.period,
          volumeCreated: rec.volumeCreated,
          volumeClosed: rec.volumeClosed,
          backlogCount: ev.backlogCount,
          backlogRatioPct: ev.backlogRatioPct,
          slaCompliancePct: rec.slaCompliancePct,
          resolutionHrs: rec.resolutionHrs,
          satisfactionScore: rec.satisfactionScore,
          unitCostUsd: rec.unitCostUsd,
          policySnapshot,
          computedStatus: ev.status,
          effectiveStatus: ev.status,
          riskScore: ev.riskScore,
          confidence: ev.confidence,
          confidenceDrivers: ev.confidenceDrivers,
          primaryDriver: ev.primaryDriver,
          recommendedAction: ev.recommendedAction,
          breaches: ev.breaches,
          components: ev.components,
          workflowState: 'open',
          createdAt: now,
          updatedAt: now,
          history: [
            {
              id: genId('TR'),
              timestamp: now,
              actor: 'Scoring Engine',
              actionType: 'created',
              fromState: null,
              toState: 'open',
              fromStatus: ev.status,
              toStatus: ev.status,
              reason: `Initial ingestion evaluation under ${policySnapshot.name}.`,
            },
          ],
        };
      });

      const newRun: SimulationRun = {
        id: runId,
        name: `${cleanName} — Initial Baseline`,
        datasetId,
        policySnapshot,
        createdAt: now,
        createdBy: state.operatorName,
        note: `Automatically scored ${materializedRecords.length} ingested records on import.`,
        summary,
        decisionIds: newDecisions.map((d) => d.id),
      };

      const auditEntries: AuditEntry[] = [
        {
          id: genId('AUD'),
          timestamp: now,
          actor: state.operatorName,
          entityType: 'run',
          entityId: runId,
          action: 'SIMULATION_COMMITTED',
          summary: `Auto-scored ${cleanName} (${runId})`,
          details: `${summary.passingCount} passing · ${summary.warningCount} warning · ${summary.criticalCount} critical · Avg risk ${summary.avgRiskScore}.`,
        },
        {
          id: genId('AUD'),
          timestamp: now,
          actor: state.operatorName,
          entityType: 'dataset',
          entityId: datasetId,
          action: 'DATASET_INGESTED',
          summary: `Ingested dataset: ${cleanName}`,
          details: `Imported ${materializedRecords.length} validated records (${meta.columnNames.length} mapped fields).`,
        },
      ];

      setState((prev) => ({
        ...prev,
        datasets: [newDataset, ...prev.datasets],
        activeDatasetId: datasetId,
        records: [...materializedRecords, ...prev.records],
        runs: [newRun, ...prev.runs],
        decisions: [...newDecisions, ...prev.decisions],
        auditLog: [...auditEntries, ...prev.auditLog],
        lastUpdatedAt: now,
      }));

      setFilters({
        datasetId,
        search: '',
        status: 'all',
        workflowState: 'all',
        category: 'all',
        owner: 'all',
        period: 'all',
        runId,
      });

      notify(
        'Dataset Ingested & Scored',
        `${cleanName} (${materializedRecords.length} rows) added and scored as ${runId}.`,
        'success'
      );

      return { ok: true, datasetId, runId };
    },
    [state.policy, state.runs.length, state.operatorName, notify]
  );

  const addSingleRecord = useCallback(
    (raw: Omit<OperationalRecord, 'id' | 'datasetId'>) => {
      const dsId = activeDataset?.id;
      if (!dsId) return { ok: false, error: 'No active dataset selected.' };
      if (!raw.title.trim()) return { ok: false, error: 'Record title is required.' };
      if (raw.volumeCreated <= 0) return { ok: false, error: 'Volume created must be greater than 0.' };
      if (raw.volumeClosed < 0 || raw.volumeClosed > raw.volumeCreated) {
        return { ok: false, error: 'Volume closed must be between 0 and volume created.' };
      }
      if (raw.slaCompliancePct < 0 || raw.slaCompliancePct > 100) {
        return { ok: false, error: 'SLA Compliance % must be between 0 and 100.' };
      }
      if (raw.resolutionHrs <= 0) return { ok: false, error: 'Resolution hours must be greater than 0.' };
      if (raw.satisfactionScore < 1 || raw.satisfactionScore > 5) {
        return { ok: false, error: 'Satisfaction score must be between 1.0 and 5.0.' };
      }

      const now = new Date().toISOString();
      const recordId = genId('REC');
      const newRecord: OperationalRecord = {
        ...raw,
        id: recordId,
        datasetId: dsId,
        title: raw.title.trim(),
        category: raw.category.trim() || 'General',
        owner: raw.owner.trim() || state.operatorName,
        region: raw.region.trim() || 'Global',
      };

      const targetRunId = effectiveRunId || latestRunForActiveDataset?.id;
      const runPolicy = latestRunForActiveDataset?.policySnapshot || state.policy;
      const ev = evaluateRecord(newRecord, runPolicy);
      const decisionId = genId('DEC');

      const newDecision: DecisionRecord = {
        id: decisionId,
        runId: targetRunId || 'RUN-LIVE',
        datasetId: dsId,
        recordId,
        recordTitle: newRecord.title,
        category: newRecord.category,
        priority: newRecord.priority,
        owner: newRecord.owner,
        region: newRecord.region,
        period: newRecord.period,
        volumeCreated: newRecord.volumeCreated,
        volumeClosed: newRecord.volumeClosed,
        backlogCount: ev.backlogCount,
        backlogRatioPct: ev.backlogRatioPct,
        slaCompliancePct: newRecord.slaCompliancePct,
        resolutionHrs: newRecord.resolutionHrs,
        satisfactionScore: newRecord.satisfactionScore,
        unitCostUsd: newRecord.unitCostUsd,
        policySnapshot: { ...runPolicy, weights: { ...runPolicy.weights } },
        computedStatus: ev.status,
        effectiveStatus: ev.status,
        riskScore: ev.riskScore,
        confidence: ev.confidence,
        confidenceDrivers: ev.confidenceDrivers,
        primaryDriver: ev.primaryDriver,
        recommendedAction: ev.recommendedAction,
        breaches: ev.breaches,
        components: ev.components,
        workflowState: 'open',
        createdAt: now,
        updatedAt: now,
        history: [
          {
            id: genId('TR'),
            timestamp: now,
            actor: 'Scoring Engine',
            actionType: 'created',
            fromState: null,
            toState: 'open',
            fromStatus: ev.status,
            toStatus: ev.status,
            reason: `Manually logged and scored under ${runPolicy.name} (Risk ${ev.riskScore}/100).`,
          },
        ],
      };

      const auditEntry: AuditEntry = {
        id: genId('AUD'),
        timestamp: now,
        actor: state.operatorName,
        entityType: 'record',
        entityId: recordId,
        action: 'RECORD_ADDED',
        summary: `Added record: ${newRecord.title}`,
        details: `Scored ${ev.status.toUpperCase()} (${ev.riskScore}/100) · SLA ${newRecord.slaCompliancePct}% · Res ${newRecord.resolutionHrs}h · CSAT ${newRecord.satisfactionScore}.`,
        nextValue: `${ev.status} (${decisionId})`,
      };

      setState((prev) => {
        const nextDecisions = [newDecision, ...prev.decisions];
        const runDecisions = targetRunId
          ? nextDecisions.filter((d) => d.datasetId === dsId && d.runId === targetRunId)
          : [];
        const recomputed = runDecisions.length > 0 ? computeMetricsFromDecisions(runDecisions) : null;
        return {
          ...prev,
          records: [newRecord, ...prev.records],
          decisions: nextDecisions,
          runs: prev.runs.map((r) =>
            r.id === targetRunId && recomputed
              ? {
                  ...r,
                  decisionIds: [decisionId, ...r.decisionIds],
                  summary: {
                    totalRecords: recomputed.totalRecords,
                    passingCount: recomputed.passingCount,
                    warningCount: recomputed.warningCount,
                    criticalCount: recomputed.criticalCount,
                    breachCount: recomputed.breachCount,
                    avgRiskScore: recomputed.avgRiskScore,
                    complianceRatePct: recomputed.complianceRatePct,
                    totalVolumeCreated: recomputed.totalVolumeCreated,
                    totalVolumeClosed: recomputed.totalVolumeClosed,
                    totalBacklog: recomputed.totalBacklog,
                    estimatedExposureUsd: recomputed.estimatedExposureUsd,
                  },
                }
              : r
          ),
          auditLog: [auditEntry, ...prev.auditLog],
          lastUpdatedAt: now,
        };
      });

      notify('Record Added & Scored', `${newRecord.title} classified as ${ev.status} (${ev.riskScore}).`, 'success');
      return { ok: true, decisionId };
    },
    [activeDataset?.id, effectiveRunId, latestRunForActiveDataset, state.policy, state.operatorName, notify]
  );

  const deleteDataset = useCallback(
    (datasetId: string) => {
      if (state.datasets.length <= 1) {
        return { ok: false, error: 'Cannot delete the only remaining dataset.' };
      }
      const target = state.datasets.find((d) => d.id === datasetId);
      if (!target) return { ok: false, error: 'Dataset not found.' };

      const now = new Date().toISOString();
      const remaining = state.datasets.filter((d) => d.id !== datasetId);
      const nextActive = state.activeDatasetId === datasetId ? remaining[0].id : state.activeDatasetId;
      const nextRun = state.runs
        .filter((r) => r.datasetId === nextActive)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

      const auditEntry: AuditEntry = {
        id: genId('AUD'),
        timestamp: now,
        actor: state.operatorName,
        entityType: 'dataset',
        entityId: datasetId,
        action: 'DATASET_DELETED',
        summary: `Deleted dataset: ${target.name}`,
        details: `Removed dataset and linked records, runs, and decision entries.`,
      };

      setState((prev) => ({
        ...prev,
        datasets: remaining,
        activeDatasetId: nextActive,
        records: prev.records.filter((r) => r.datasetId !== datasetId),
        runs: prev.runs.filter((r) => r.datasetId !== datasetId),
        decisions: prev.decisions.filter((d) => d.datasetId !== datasetId),
        auditLog: [auditEntry, ...prev.auditLog],
        lastUpdatedAt: now,
      }));

      setFilters({
        datasetId: nextActive,
        search: '',
        status: 'all',
        workflowState: 'all',
        category: 'all',
        owner: 'all',
        period: 'all',
        runId: nextRun?.id || '',
      });

      notify('Dataset Deleted', `Removed '${target.name}' and its linked decision records.`, 'info');
      return { ok: true };
    },
    [state.datasets, state.activeDatasetId, state.runs, state.operatorName, notify]
  );

  const resetToBaseline = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    setSelectedDecisionId(null);
    const defaultRun = fresh.runs
      .filter((r) => r.datasetId === fresh.activeDatasetId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    setFilters({
      datasetId: fresh.activeDatasetId,
      search: '',
      status: 'all',
      workflowState: 'all',
      category: 'all',
      owner: 'all',
      period: 'all',
      runId: defaultRun?.id || '',
    });
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    notify('Baseline Restored', 'All datasets, policies, simulation runs, and audit entries reset to seed baseline.', 'info');
  }, [notify]);

  const value: PlatformContextValue = {
    state,
    filters: { ...filters, runId: effectiveRunId },
    setFilters,
    resetFilters,
    activeDataset,
    activeDatasetRecords,
    activeDatasetRuns,
    latestRunForActiveDataset,
    activeRunDecisions,
    filteredDecisions,
    overviewMetrics,
    selectedDecisionId,
    selectedDecision,
    openDecisionDrawer,
    closeDecisionDrawer,
    setActiveDataset,
    setActiveRun,
    updatePolicy,
    commitSimulationRun,
    transitionDecision,
    ingestDataset,
    addSingleRecord,
    deleteDataset,
    resetToBaseline,
  };

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within a PlatformProvider.');
  }
  return ctx;
}
