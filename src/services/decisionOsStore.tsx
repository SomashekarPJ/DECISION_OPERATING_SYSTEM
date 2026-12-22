import React, {
  createContext,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AuditLogEntry,
  ChartPref,
  ChartSpec,
  ColumnarDataset,
  CommittedRun,
  CrossFilterState,
  DatasetMeta,
  DatasetUserConfig,
  PersistedAppConfig,
  RowOverride,
  SemanticRole,
  SnapshotEvaluation,
  ThresholdRule,
  WorkflowStatus,
} from '../types/engine.ts';
import type { ForecastOutput } from '../types/agent.ts';
import {
  AgentStageName,
  ApprovedDecisionContract,
  CompactDatasetProfile,
  ConfidenceBreakdown,
  CriterionConfig,
  DeterministicScoreResult,
  MissionState,
  PredictionAccuracyReport,
  ProposedWeightChange,
  SCHEMA_VERSION,
  ScoringMethod,
  SessionTtlMinutes,
} from '../types/decisionPipeline.ts';
import { SAMPLE_DATASETS } from '../data/sampleDatasets.ts';
import {
  buildCompactDatasetProfile,
  evaluateColumnarSnapshot,
  getEffectiveRole,
  synthesizeInitialRules,
} from './columnarEngine.ts';
import { synthesizeCharts } from './chartSynthesis.ts';
import {
  computeConfidenceBreakdown,
  normalizeWeights,
  runDeterministicDecisionEngine,
} from './deterministicScoring.ts';
import { runPredictiveBacktest } from './predictiveEngine.ts';
import {
  buildDecisionMatrixFromDataset,
  buildPredictiveInputFromDataset,
} from './decisionPipelineBuilder.ts';
import { sealDecisionContract } from './contractCrypto.ts';
import {
  deleteDatasetFromIdb,
  listDatasetMetasFromIdb,
  loadDatasetFromIdb,
  saveDatasetToIdb,
} from './indexedDbStore.ts';

const CONFIG_KEY = 'decision_os_v3_config';
const SESSION_TTL_KEY = 'decision_os_session_ttl_v1';
const AGENT_CHAT_KEY = 'decision_os_agent_chats_v1';

function makeEmptyStage<T>() {
  return {
    status: 'idle' as const,
    attempts: 0,
    durationMs: 0,
    error: null,
    output: null as T | null,
    updatedAt: null,
  };
}

function makeIdleMission(datasetId: string | null = null, calculationVersion = 'v1'): MissionState {
  return {
    missionId: null,
    datasetId,
    schemaVersion: SCHEMA_VERSION,
    calculationVersion,
    status: 'idle',
    usedLlm: false,
    modelName: null,
    startedAt: null,
    completedAt: null,
    failedStage: null,
    error: null,
    stages: {
      data: makeEmptyStage(),
      analysis: makeEmptyStage(),
      risk: makeEmptyStage(),
      recommendation: makeEmptyStage(),
    },
  };
}

function loadSessionTtl(): { ttlMinutes: SessionTtlMinutes; expiresAt: number } {
  const valid: SessionTtlMinutes[] = [15, 30, 60, 120];
  try {
    const raw = window.localStorage.getItem(SESSION_TTL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { ttlMinutes?: number; expiresAt?: number };
      const mins = valid.includes(parsed.ttlMinutes as SessionTtlMinutes)
        ? (parsed.ttlMinutes as SessionTtlMinutes)
        : 60;
      const exp = typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()
        ? parsed.expiresAt
        : Date.now() + mins * 60_000;
      return { ttlMinutes: mins, expiresAt: exp };
    }
  } catch {
    // ignore storage errors
  }
  return { ttlMinutes: 60, expiresAt: Date.now() + 60 * 60_000 };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function emptyFilters(): CrossFilterState {
  return {
    categories: {},
    timeRange: null,
    numericRange: null,
    statusFilter: 'all',
    searchQuery: '',
  };
}

function emptyDatasetConfig(): DatasetUserConfig {
  return {
    roleOverrides: {},
    droppedColumns: [],
    thresholdRules: [],
    chartPrefs: {},
    overrides: {},
    runs: [],
  };
}

function loadConfig(): PersistedAppConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedAppConfig;
      if (parsed && parsed.version === 3 && parsed.datasetConfigs && Array.isArray(parsed.auditLog)) {
        return parsed;
      }
    }
  } catch {
    // fall through to clean default config
  }
  return {
    version: 3,
    activeDatasetId: SAMPLE_DATASETS[0].id,
    operatorName: 'Operations Lead',
    datasetConfigs: {},
    auditLog: [],
  };
}

export interface IngestProgressState {
  active: boolean;
  pct: number;
  stage: string;
  fileName: string;
}

export interface DecisionOsContextValue {
  // Dataset catalog & active columnar snapshot
  datasetMetas: DatasetMeta[];
  activeDataset: ColumnarDataset | null;
  activeDatasetConfig: DatasetUserConfig;
  loadingDataset: boolean;
  ingestProgress: IngestProgressState | null;
  ingestError: string | null;
  clearIngestError: () => void;

  // Derived single-source-of-truth state
  effectiveRules: ThresholdRule[];
  synthesizedCharts: ChartSpec[];
  hiddenChartsCount: number;
  evaluation: SnapshotEvaluation | null;
  filters: CrossFilterState;
  rawSearchInput: string;
  setRawSearchInput: (q: string) => void;
  hasActiveFilters: boolean;
  auditLog: AuditLogEntry[];

  // Cross-filtering
  toggleCategoryFilter: (col: string, val: string) => void;
  setTimeRangeFilter: (col: string, minMs: number, maxMs: number, label: string) => void;
  setNumericRangeFilter: (col: string, min: number, max: number, label: string) => void;
  setStatusFilter: (s: CrossFilterState['statusFilter']) => void;
  clearAllFilters: () => void;

  // Closed-loop actions
  switchDataset: (datasetId: string) => void;
  ingestFile: (file: File) => Promise<void>;
  deleteUploadedDataset: (datasetId: string) => Promise<void>;
  setColumnRole: (colName: string, role: SemanticRole) => void;
  toggleDropColumn: (colName: string) => void;
  updateRule: (ruleId: string, patch: Partial<ThresholdRule>) => void;
  resetRulesToAuto: () => void;
  commitRun: (name: string, note: string) => { ok: boolean; error?: string };
  applyRowOverride: (
    rowIndex: number,
    entityId: string,
    status: WorkflowStatus,
    previousStatus: WorkflowStatus,
    reason: string
  ) => { ok: boolean; error?: string };
  clearRowOverride: (rowIndex: number, entityId: string) => void;
  updateChartPref: (chartId: string, patch: Partial<ChartPref>) => void;
  restoreHiddenCharts: () => void;

  // Shared drill-down drawer
  selectedRowIndex: number | null;
  openRowDrawer: (rowIndex: number) => void;
  closeRowDrawer: () => void;

  // Agent forecast overlay & audit logging handoff
  forecastOverlay: ForecastOutput | null;
  setForecastOverlay: (forecast: ForecastOutput | null) => void;
  clearForecastOverlay: () => void;
  logAgentDecision: (summary: string, details: string) => void;

  // Compact profile, 4-agent mission, deterministic scoring, predictive accuracy, approval & TTL
  compactProfile: CompactDatasetProfile | null;
  mission: MissionState;
  scoringMethod: ScoringMethod;
  calculationVersion: string;
  customCriteria: CriterionConfig[] | null;
  scoreResult: DeterministicScoreResult | null;
  predictionReport: PredictionAccuracyReport | null;
  confidenceBreakdown: ConfidenceBreakdown | null;
  analyticsBusy: boolean;
  approvedContract: ApprovedDecisionContract | null;
  operatorName: string;
  runMission: (retryStage?: AgentStageName) => Promise<void>;
  toggleScoringMethod: (method: ScoringMethod) => void;
  applyCriteriaWeightChanges: (changes: ProposedWeightChange[], summary?: string) => void;
  updateCriterionWeight: (criterionId: string, newWeight: number) => void;
  toggleCriterionDirection: (criterionId: string) => void;
  resetCustomCriteria: () => void;
  approveDecisionContract: (approverNote: string) => Promise<{ ok: boolean; error?: string; contract?: ApprovedDecisionContract }>;
  sessionTtlMinutes: SessionTtlMinutes;
  sessionRemainingSec: number;
  setSessionTtl: (minutes: SessionTtlMinutes) => void;
  purgeSession: (reason?: string) => Promise<void>;
}

const DecisionOsContext = createContext<DecisionOsContextValue | null>(null);

export const DecisionOsProvider: React.FC<{
  children: React.ReactNode;
  onNotify?: (title: string, message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}> = ({ children, onNotify }) => {
  const [config, setConfig] = useState<PersistedAppConfig>(() => loadConfig());
  const [uploadedMetas, setUploadedMetas] = useState<DatasetMeta[]>([]);
  const [activeDataset, setActiveDataset] = useState<ColumnarDataset | null>(null);
  const [loadingDataset, setLoadingDataset] = useState<boolean>(true);
  const [ingestProgress, setIngestProgress] = useState<IngestProgressState | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [forecastOverlay, setForecastOverlay] = useState<ForecastOutput | null>(null);

  const [filters, setFilters] = useState<CrossFilterState>(emptyFilters);
  const [rawSearchInput, setRawSearchInput] = useState('');

  // Pipeline state (deterministic scoring, mission, contract, session TTL)
  const [mission, setMission] = useState<MissionState>(() => makeIdleMission(null, 'v1'));
  const [scoringMethod, setScoringMethod] = useState<ScoringMethod>('topsis');
  const [calcVersionNum, setCalcVersionNum] = useState<number>(1);
  const [customCriteria, setCustomCriteria] = useState<CriterionConfig[] | null>(null);
  const [scoreResult, setScoreResult] = useState<DeterministicScoreResult | null>(null);
  const [predictionReport, setPredictionReport] = useState<PredictionAccuracyReport | null>(null);
  const [analyticsBusy, setAnalyticsBusy] = useState<boolean>(false);
  const [approvedContract, setApprovedContract] = useState<ApprovedDecisionContract | null>(null);

  const initialTtl = useMemo(() => loadSessionTtl(), []);
  const [sessionTtlMinutes, setSessionTtlMinutes] = useState<SessionTtlMinutes>(initialTtl.ttlMinutes);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number>(initialTtl.expiresAt);
  const [sessionRemainingSec, setSessionRemainingSec] = useState<number>(() =>
    Math.max(0, Math.round((initialTtl.expiresAt - Date.now()) / 1000))
  );

  // Cache built-in columnar datasets in ref so switching is instantaneous
  const builtInCacheRef = useRef<Map<string, ColumnarDataset>>(new Map());
  const workerRef = useRef<Worker | null>(null);
  const analyticsWorkerRef = useRef<Worker | null>(null);
  const analyticsReqIdRef = useRef<string>('');
  const uploadedMetasRef = useRef<DatasetMeta[]>([]);

  useEffect(() => {
    uploadedMetasRef.current = uploadedMetas;
  }, [uploadedMetas]);

  const calculationVersion = `v${calcVersionNum}`;

  const notify = useCallback(
    (title: string, message: string, type: 'success' | 'warning' | 'info' | 'error' = 'info') => {
      onNotify?.(title, message, type);
    },
    [onNotify]
  );

  // Persist ONLY lightweight config to localStorage (never raw datasets!)
  useEffect(() => {
    try {
      window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [config]);

  // Debounce text search (180ms) for 60fps typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => (prev.searchQuery === rawSearchInput ? prev : { ...prev, searchQuery: rawSearchInput }));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [rawSearchInput]);

  // Cleanup workers on unmount
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      analyticsWorkerRef.current?.terminate();
      analyticsWorkerRef.current = null;
    };
  }, []);

  const getWorker = useCallback(() => {
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('../workers/dataEngine.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return workerRef.current;
  }, []);

  const getAnalyticsWorker = useCallback(() => {
    if (!analyticsWorkerRef.current) {
      analyticsWorkerRef.current = new Worker(new URL('../workers/analytics.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return analyticsWorkerRef.current;
  }, []);

  const getBuiltInDataset = useCallback((id: string): ColumnarDataset | null => {
    const cached = builtInCacheRef.current.get(id);
    if (cached) return cached;
    const spec = SAMPLE_DATASETS.find((s) => s.id === id);
    if (!spec) return null;
    const built = spec.build();
    builtInCacheRef.current.set(id, built);
    return built;
  }, []);

  const loadDatasetById = useCallback(
    async (id: string): Promise<ColumnarDataset | null> => {
      const builtIn = getBuiltInDataset(id);
      if (builtIn) return builtIn;
      return loadDatasetFromIdb(id);
    },
    [getBuiltInDataset]
  );

  // Initial boot: load uploaded dataset metadata from IndexedDB + hydrate active dataset
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingDataset(true);
      const metas = await listDatasetMetasFromIdb();
      if (cancelled) return;
      setUploadedMetas(metas);

      let ds = await loadDatasetById(config.activeDatasetId);
      if (!ds) {
        ds = getBuiltInDataset(SAMPLE_DATASETS[0].id);
        if (ds && !cancelled) {
          setConfig((prev) => ({ ...prev, activeDatasetId: SAMPLE_DATASETS[0].id }));
        }
      }
      if (!cancelled) {
        setActiveDataset(ds);
        setLoadingDataset(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const datasetMetas = useMemo<DatasetMeta[]>(() => {
    const builtInMetas: DatasetMeta[] = SAMPLE_DATASETS.map((s) => ({
      id: s.id,
      name: s.name,
      sourceFormat: 'builtin',
      description: s.description,
      sizeBytes: 0,
      rowCount: s.id === 'builtin-cloud-reliability' ? 1800 : s.id === 'builtin-clinical-biomarkers' ? 640 : 950,
      columnCount: s.id === 'builtin-clinical-biomarkers' ? 10 : 9,
      importedAt: '2026-12-01T00:00:00.000Z',
      isBuiltIn: true,
    }));
    const sortedUploads = [...uploadedMetas].sort((a, b) => b.importedAt.localeCompare(a.importedAt));
    return [...sortedUploads, ...builtInMetas];
  }, [uploadedMetas]);

  const activeDatasetConfig = useMemo<DatasetUserConfig>(() => {
    if (!activeDataset) return emptyDatasetConfig();
    return config.datasetConfigs[activeDataset.meta.id] || emptyDatasetConfig();
  }, [config.datasetConfigs, activeDataset]);

  // Ensure effective threshold rules always exist for the active dataset
  const effectiveRules = useMemo<ThresholdRule[]>(() => {
    if (!activeDataset) return [];
    const saved = activeDatasetConfig.thresholdRules;
    if (saved && saved.length > 0) {
      // Keep only rules whose columns still exist and are not dropped
      const activeNames = new Set(
        activeDataset.profile.columns
          .filter((c) => getEffectiveRole(c, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns) !== 'ignored')
          .map((c) => c.name)
      );
      const valid = saved.filter((r) => activeNames.has(r.columnName));
      if (valid.length > 0) return valid;
    }
    return synthesizeInitialRules(
      activeDataset.profile,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );
  }, [activeDataset, activeDatasetConfig]);

  // Defer rapid slider/filter mutations so dragging stays 60fps
  const deferredRules = useDeferredValue(effectiveRules);
  const deferredFilters = useDeferredValue(filters);
  const deferredOverrides = useDeferredValue(activeDatasetConfig.overrides);

  const evaluation = useMemo<SnapshotEvaluation | null>(() => {
    if (!activeDataset) return null;
    return evaluateColumnarSnapshot(
      activeDataset,
      deferredRules,
      deferredFilters,
      deferredOverrides,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );
  }, [
    activeDataset,
    deferredRules,
    deferredFilters,
    deferredOverrides,
    activeDatasetConfig.roleOverrides,
    activeDatasetConfig.droppedColumns,
  ]);

  const allSynthesizedCharts = useMemo<ChartSpec[]>(() => {
    if (!activeDataset) return [];
    return synthesizeCharts(
      activeDataset,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns,
      activeDatasetConfig.chartPrefs
    );
  }, [
    activeDataset,
    activeDatasetConfig.roleOverrides,
    activeDatasetConfig.droppedColumns,
    activeDatasetConfig.chartPrefs,
  ]);

  const synthesizedCharts = useMemo(
    () => allSynthesizedCharts.filter((c) => !c.hidden),
    [allSynthesizedCharts]
  );

  const hiddenChartsCount = allSynthesizedCharts.length - synthesizedCharts.length;

  const compactProfile = useMemo<CompactDatasetProfile | null>(() => {
    if (!activeDataset) return null;
    return buildCompactDatasetProfile(
      activeDataset,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );
  }, [activeDataset, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns]);

  // Run deterministic scoring, Monte Carlo, and predictive backtest off-thread in analytics.worker.ts
  const recHint = mission.datasetId === activeDataset?.meta.id ? mission.stages.recommendation.output : null;
  useEffect(() => {
    if (!activeDataset || !evaluation) {
      setScoreResult(null);
      setPredictionReport(null);
      return;
    }

    const matrix = buildDecisionMatrixFromDataset(
      activeDataset,
      evaluation,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns,
      customCriteria,
      recHint
    );
    const predictive = buildPredictiveInputFromDataset(
      activeDataset,
      evaluation,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );

    const reqId = makeId('ANA');
    analyticsReqIdRef.current = reqId;
    setAnalyticsBusy(true);

    try {
      const w = getAnalyticsWorker();
      const handleMsg = (ev: MessageEvent) => {
        const msg = ev.data;
        if (!msg || msg.requestId !== reqId) return;
        w.removeEventListener('message', handleMsg);
        if (analyticsReqIdRef.current !== reqId) return;
        if (msg.type === 'complete') {
          setScoreResult(msg.scoreResult as DeterministicScoreResult);
          setPredictionReport(msg.predictionReport as PredictionAccuracyReport);
        } else {
          setScoreResult(runDeterministicDecisionEngine(matrix, scoringMethod, calculationVersion, 1000));
          setPredictionReport(runPredictiveBacktest(predictive));
        }
        setAnalyticsBusy(false);
      };
      w.addEventListener('message', handleMsg);
      w.postMessage({
        type: 'RUN_SCORING_AND_PREDICT',
        requestId: reqId,
        matrix,
        method: scoringMethod,
        calculationVersion,
        mcIterations: 1000,
        predictive,
      });
      return () => {
        w.removeEventListener('message', handleMsg);
      };
    } catch {
      setScoreResult(runDeterministicDecisionEngine(matrix, scoringMethod, calculationVersion, 1000));
      setPredictionReport(runPredictiveBacktest(predictive));
      setAnalyticsBusy(false);
      return undefined;
    }
  }, [
    activeDataset,
    evaluation,
    activeDatasetConfig.roleOverrides,
    activeDatasetConfig.droppedColumns,
    customCriteria,
    recHint,
    scoringMethod,
    calculationVersion,
    getAnalyticsWorker,
  ]);

  const confidenceBreakdown = useMemo<ConfidenceBreakdown | null>(() => {
    if (!scoreResult || !compactProfile) return null;
    return computeConfidenceBreakdown(scoreResult, compactProfile, Boolean(approvedContract));
  }, [scoreResult, compactProfile, approvedContract]);

  const hasActiveFilters =
    Object.keys(filters.categories).length > 0 ||
    filters.timeRange !== null ||
    filters.numericRange !== null ||
    filters.statusFilter !== 'all' ||
    filters.searchQuery.trim() !== '';

  const appendAudit = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'actor'>) => {
      const full: AuditLogEntry = {
        ...entry,
        id: makeId('AUD'),
        timestamp: new Date().toISOString(),
        actor: config.operatorName,
      };
      setConfig((prev) => ({
        ...prev,
        auditLog: [full, ...prev.auditLog].slice(0, 500),
      }));
    },
    [config.operatorName]
  );

  const updateDatasetConfig = useCallback(
    (datasetId: string, updater: (cur: DatasetUserConfig) => DatasetUserConfig) => {
      setConfig((prev) => {
        const current = prev.datasetConfigs[datasetId] || emptyDatasetConfig();
        return {
          ...prev,
          datasetConfigs: {
            ...prev.datasetConfigs,
            [datasetId]: updater(current),
          },
        };
      });
    },
    []
  );

  const switchDataset = useCallback(
    async (datasetId: string) => {
      if (datasetId === activeDataset?.meta.id) return;
      setLoadingDataset(true);
      setSelectedRowIndex(null);
      setForecastOverlay(null);
      setFilters(emptyFilters());
      setRawSearchInput('');
      setIngestError(null);
      setMission(makeIdleMission(datasetId, 'v1'));
      setCalcVersionNum(1);
      setCustomCriteria(null);
      setApprovedContract(null);
      const ds = await loadDatasetById(datasetId);
      if (ds) {
        setActiveDataset(ds);
        setConfig((prev) => ({ ...prev, activeDatasetId: datasetId }));
      } else {
        notify('Dataset Unavailable', 'Could not load dataset from local IndexedDB storage.', 'error');
      }
      setLoadingDataset(false);
    },
    [activeDataset?.meta.id, loadDatasetById, notify]
  );

  const ingestFile = useCallback(
    async (file: File) => {
      setIngestError(null);
      const ext = file.name.toLowerCase().split('.').pop() || '';
      let format: 'csv' | 'json' | 'ndjson' | 'xlsx' | null = null;
      if (ext === 'csv' || ext === 'tsv') format = 'csv';
      else if (ext === 'ndjson' || ext === 'jsonl') format = 'ndjson';
      else if (ext === 'json') format = 'json';
      else if (ext === 'xlsx' || ext === 'xls') format = 'xlsx';
      else {
        const msg = `Unsupported format ".${ext}". Upload a .csv, .xlsx, .json, or .ndjson file.`;
        setIngestError(msg);
        notify('Unsupported File', msg, 'error');
        return;
      }

      if (file.size === 0) {
        const msg = 'The selected file is empty.';
        setIngestError(msg);
        notify('Empty File', msg, 'error');
        return;
      }

      setIngestProgress({ active: true, pct: 2, stage: 'Reading file stream...', fileName: file.name });

      try {
        const requestId = makeId('REQ');
        const datasetId = makeId('DS');
        const cleanName = file.name.replace(/\.(csv|tsv|json|ndjson|jsonl|xlsx|xls)$/i, '');

        const worker = getWorker();
        const isBinary = format === 'xlsx';
        const binaryBuf = isBinary ? await file.arrayBuffer() : null;
        const text = isBinary ? null : await file.text();

        const parsedDataset = await new Promise<ColumnarDataset>((resolve, reject) => {
          const handleMessage = (ev: MessageEvent) => {
            const msg = ev.data;
            if (!msg || msg.requestId !== requestId) return;
            if (msg.type === 'progress') {
              setIngestProgress({ active: true, pct: msg.pct, stage: msg.stage, fileName: file.name });
            } else if (msg.type === 'complete') {
              worker.removeEventListener('message', handleMessage);
              resolve(msg.dataset as ColumnarDataset);
            } else if (msg.type === 'error') {
              worker.removeEventListener('message', handleMessage);
              reject(new Error(msg.error || 'Worker parse failed.'));
            }
          };
          worker.addEventListener('message', handleMessage);
          if (isBinary && binaryBuf) {
            worker.postMessage(
              {
                type: 'INGEST_BINARY',
                requestId,
                id: datasetId,
                name: cleanName,
                format: 'xlsx',
                sizeBytes: file.size,
                buffer: binaryBuf,
                isBuiltIn: false,
                description: `Uploaded XLSX (${(file.size / 1024).toFixed(1)} KB).`,
              },
              [binaryBuf]
            );
          } else {
            worker.postMessage({
              type: 'INGEST_TEXT',
              requestId,
              id: datasetId,
              name: cleanName,
              format,
              sizeBytes: file.size,
              text: text || '',
              isBuiltIn: false,
              description: `Uploaded ${format.toUpperCase()} (${(file.size / 1024).toFixed(1)} KB).`,
            });
          }
        });
        setMission(makeIdleMission(parsedDataset.meta.id, 'v1'));
        setCalcVersionNum(1);
        setCustomCriteria(null);
        setApprovedContract(null);

        await saveDatasetToIdb(parsedDataset);
        setUploadedMetas((prev) => [parsedDataset.meta, ...prev.filter((m) => m.id !== parsedDataset.meta.id)]);
        setActiveDataset(parsedDataset);
        setSelectedRowIndex(null);
        setForecastOverlay(null);
        setFilters(emptyFilters());
        setRawSearchInput('');
        setConfig((prev) => ({
          ...prev,
          activeDatasetId: parsedDataset.meta.id,
          auditLog: [
            {
              id: makeId('AUD'),
              timestamp: new Date().toISOString(),
              datasetId: parsedDataset.meta.id,
              datasetName: parsedDataset.meta.name,
              type: 'dataset_ingested' as const,
              summary: `Ingested ${parsedDataset.meta.name} (${parsedDataset.meta.rowCount.toLocaleString()} rows)`,
              details: `Profiled ${parsedDataset.meta.columnCount} columns in ${parsedDataset.profile.profileTimeMs}ms (${parsedDataset.profile.parseWarnings.length} warnings).`,
              actor: prev.operatorName,
            },
            ...prev.auditLog,
          ].slice(0, 500),
        }));

        notify(
          'Dataset Profiled & Ready',
          `${parsedDataset.meta.name}: ${parsedDataset.meta.rowCount.toLocaleString()} rows × ${parsedDataset.meta.columnCount} cols in ${parsedDataset.profile.profileTimeMs}ms.`,
          'success'
        );
      } catch (err) {
        const msg = (err as Error).message || 'Failed to parse dataset.';
        setIngestError(msg);
        notify('Ingestion Failed', msg, 'error');
      } finally {
        setIngestProgress(null);
      }
    },
    [getWorker, notify]
  );

  const deleteUploadedDataset = useCallback(
    async (datasetId: string) => {
      await deleteDatasetFromIdb(datasetId);
      setUploadedMetas((prev) => prev.filter((m) => m.id !== datasetId));
      setConfig((prev) => {
        const nextConfigs = { ...prev.datasetConfigs };
        delete nextConfigs[datasetId];
        return {
          ...prev,
          datasetConfigs: nextConfigs,
          activeDatasetId: prev.activeDatasetId === datasetId ? SAMPLE_DATASETS[0].id : prev.activeDatasetId,
        };
      });
      if (activeDataset?.meta.id === datasetId) {
        const fallback = getBuiltInDataset(SAMPLE_DATASETS[0].id);
        setActiveDataset(fallback);
        setFilters(emptyFilters());
        setRawSearchInput('');
        setSelectedRowIndex(null);
      }
      notify('Dataset Deleted', 'Removed uploaded dataset from IndexedDB.', 'info');
    },
    [activeDataset?.meta.id, getBuiltInDataset, notify]
  );

  const toggleCategoryFilter = useCallback((col: string, val: string) => {
    setFilters((prev) => {
      const nextCats = { ...prev.categories };
      if (nextCats[col] === val) delete nextCats[col];
      else nextCats[col] = val;
      return { ...prev, categories: nextCats };
    });
  }, []);

  const setTimeRangeFilter = useCallback((col: string, minMs: number, maxMs: number, label: string) => {
    setFilters((prev) => ({
      ...prev,
      timeRange:
        prev.timeRange && prev.timeRange.col === col && prev.timeRange.minMs === minMs && prev.timeRange.maxMs === maxMs
          ? null
          : { col, minMs, maxMs, label },
    }));
  }, []);

  const setNumericRangeFilter = useCallback((col: string, min: number, max: number, label: string) => {
    setFilters((prev) => ({
      ...prev,
      numericRange:
        prev.numericRange && prev.numericRange.col === col && prev.numericRange.min === min && prev.numericRange.max === max
          ? null
          : { col, min, max, label },
    }));
  }, []);

  const setStatusFilter = useCallback((s: CrossFilterState['statusFilter']) => {
    setFilters((prev) => ({ ...prev, statusFilter: s }));
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters(emptyFilters());
    setRawSearchInput('');
  }, []);

  const setColumnRole = useCallback(
    (colName: string, role: SemanticRole) => {
      if (!activeDataset) return;
      const col = activeDataset.profile.columns.find((c) => c.name === colName);
      const prevRole = col ? getEffectiveRole(col, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns) : 'unknown';
      updateDatasetConfig(activeDataset.meta.id, (cur) => ({
        ...cur,
        roleOverrides: { ...cur.roleOverrides, [colName]: role },
        droppedColumns: role === 'ignored' ? cur.droppedColumns : cur.droppedColumns.filter((c) => c !== colName),
        thresholdRules: [], // Re-synthesize default rules from updated semantic roles
      }));
      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'role_changed',
        summary: `Role changed: ${colName} → ${role}`,
        details: `Recomputed synthesized charts and KPIs.`,
        previousValue: prevRole,
        nextValue: role,
      });
    },
    [activeDataset, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns, updateDatasetConfig, appendAudit]
  );

  const toggleDropColumn = useCallback(
    (colName: string) => {
      if (!activeDataset) return;
      const isDropped = activeDatasetConfig.droppedColumns.includes(colName);
      updateDatasetConfig(activeDataset.meta.id, (cur) => ({
        ...cur,
        droppedColumns: isDropped
          ? cur.droppedColumns.filter((c) => c !== colName)
          : [...cur.droppedColumns, colName],
      }));
      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'column_toggled',
        summary: `${isDropped ? 'Restored' : 'Dropped'} column: ${colName}`,
        details: `Charts and scoring rules updated immediately.`,
      });
    },
    [activeDataset, activeDatasetConfig.droppedColumns, updateDatasetConfig, appendAudit]
  );

  const updateRule = useCallback(
    (ruleId: string, patch: Partial<ThresholdRule>) => {
      if (!activeDataset) return;
      updateDatasetConfig(activeDataset.meta.id, (cur) => {
        const baseRules =
          cur.thresholdRules.length > 0
            ? cur.thresholdRules
            : synthesizeInitialRules(activeDataset.profile, cur.roleOverrides, cur.droppedColumns);
        return {
          ...cur,
          thresholdRules: baseRules.map((r) => (r.id === ruleId ? { ...r, ...patch, autoGenerated: false } : r)),
        };
      });
    },
    [activeDataset, updateDatasetConfig]
  );

  const resetRulesToAuto = useCallback(() => {
    if (!activeDataset) return;
    const autoRules = synthesizeInitialRules(
      activeDataset.profile,
      activeDatasetConfig.roleOverrides,
      activeDatasetConfig.droppedColumns
    );
    updateDatasetConfig(activeDataset.meta.id, (cur) => ({
      ...cur,
      thresholdRules: autoRules,
    }));
    appendAudit({
      datasetId: activeDataset.meta.id,
      datasetName: activeDataset.meta.name,
      type: 'threshold_updated',
      summary: `Reset threshold rules to auto-profiled quantiles`,
      details: `Regenerated ${autoRules.length} rules from dataset distribution.`,
    });
    notify('Thresholds Reset', 'Restored auto-profiled quantile thresholds.', 'info');
  }, [activeDataset, activeDatasetConfig.roleOverrides, activeDatasetConfig.droppedColumns, updateDatasetConfig, appendAudit, notify]);

  const commitRun = useCallback(
    (name: string, note: string) => {
      if (!activeDataset || !evaluation) return { ok: false, error: 'No active dataset loaded.' };
      const cleanName = name.trim();
      if (!cleanName) return { ok: false, error: 'Run name is required.' };

      const run: CommittedRun = {
        id: makeId('RUN'),
        datasetId: activeDataset.meta.id,
        name: cleanName,
        note: note.trim(),
        createdAt: new Date().toISOString(),
        actor: config.operatorName,
        totalRows: evaluation.summary.totalRows,
        filteredRows: evaluation.summary.filteredRows,
        passCount: evaluation.summary.passCount,
        warningCount: evaluation.summary.warningCount,
        criticalCount: evaluation.summary.criticalCount,
        avgRisk: evaluation.summary.avgRisk,
        rulesSnapshot: effectiveRules.map((r) => ({ ...r })),
      };

      updateDatasetConfig(activeDataset.meta.id, (cur) => ({
        ...cur,
        runs: [run, ...cur.runs],
      }));

      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'run_committed',
        summary: `Committed run: ${cleanName}`,
        details: `${run.passCount} pass · ${run.warningCount} warning · ${run.criticalCount} critical · Avg risk ${run.avgRisk} (${run.filteredRows.toLocaleString()} rows).`,
      });

      notify('Run Committed', `${cleanName} logged to Audit & Governance.`, 'success');
      return { ok: true };
    },
    [activeDataset, evaluation, effectiveRules, config.operatorName, updateDatasetConfig, appendAudit, notify]
  );

  const applyRowOverride = useCallback(
    (
      rowIndex: number,
      entityId: string,
      status: WorkflowStatus,
      previousStatus: WorkflowStatus,
      reason: string
    ) => {
      if (!activeDataset) return { ok: false, error: 'No active dataset.' };
      const cleanReason = reason.trim();
      if ((status === 'override' || status === 'escalated') && cleanReason.length < 5) {
        return { ok: false, error: 'Reason note is required (minimum 5 characters).' };
      }

      const ov: RowOverride = {
        rowIndex,
        entityId,
        status,
        previousStatus,
        reason: cleanReason || `Status changed from ${previousStatus} to ${status}.`,
        actor: config.operatorName,
        updatedAt: new Date().toISOString(),
      };

      updateDatasetConfig(activeDataset.meta.id, (cur) => ({
        ...cur,
        overrides: { ...cur.overrides, [rowIndex]: ov },
      }));

      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'status_override',
        summary: `${entityId} → ${status.toUpperCase()}`,
        details: ov.reason,
        rowIndex,
        entityId,
        previousValue: previousStatus,
        nextValue: status,
      });

      notify('Decision Updated', `${entityId} marked ${status}. KPIs and charts updated.`, 'success');
      return { ok: true };
    },
    [activeDataset, config.operatorName, updateDatasetConfig, appendAudit, notify]
  );

  const clearRowOverride = useCallback(
    (rowIndex: number, entityId: string) => {
      if (!activeDataset) return;
      updateDatasetConfig(activeDataset.meta.id, (cur) => {
        const next = { ...cur.overrides };
        delete next[rowIndex];
        return { ...cur, overrides: next };
      });
      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'status_override',
        summary: `Cleared override on ${entityId}`,
        details: `Reverted to rule-computed status.`,
        rowIndex,
        entityId,
      });
      notify('Override Cleared', `${entityId} reverted to computed status.`, 'info');
    },
    [activeDataset, updateDatasetConfig, appendAudit, notify]
  );

  const updateChartPref = useCallback(
    (chartId: string, patch: Partial<ChartPref>) => {
      if (!activeDataset) return;
      updateDatasetConfig(activeDataset.meta.id, (cur) => ({
        ...cur,
        chartPrefs: {
          ...cur.chartPrefs,
          [chartId]: { ...(cur.chartPrefs[chartId] || {}), ...patch },
        },
      }));
    },
    [activeDataset, updateDatasetConfig]
  );

  const restoreHiddenCharts = useCallback(() => {
    if (!activeDataset) return;
    updateDatasetConfig(activeDataset.meta.id, (cur) => {
      const next: Record<string, ChartPref> = {};
      for (const [id, pref] of Object.entries(cur.chartPrefs)) {
        next[id] = { ...pref, hidden: false };
      }
      return { ...cur, chartPrefs: next };
    });
  }, [activeDataset, updateDatasetConfig]);

  const clearForecastOverlay = useCallback(() => {
    setForecastOverlay(null);
  }, []);

  const logAgentDecision = useCallback(
    (summary: string, details: string) => {
      if (!activeDataset) return;
      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'chart_action',
        summary: summary.slice(0, 140),
        details: details.slice(0, 600),
      });
      notify('Logged to Audit', 'Agent recommendation recorded in the immutable audit ledger.', 'success');
    },
    [activeDataset, appendAudit, notify]
  );

  // =========================================================================
  // 4-Agent Sequential Mission, Scoring Controls, Approval Contract & TTL
  // =========================================================================

  const runMission = useCallback(
    async (retryStage?: AgentStageName) => {
      if (!activeDataset || !compactProfile) return;
      const missionId = retryStage && mission.missionId ? mission.missionId : makeId('MSN');
      const nowIso = new Date().toISOString();

      setMission((prev) => ({
        ...prev,
        missionId,
        datasetId: activeDataset.meta.id,
        schemaVersion: SCHEMA_VERSION,
        calculationVersion,
        status: retryStage ? 'retrying' : 'running',
        startedAt: retryStage ? prev.startedAt || nowIso : nowIso,
        completedAt: null,
        failedStage: null,
        error: null,
        stages: {
          data: {
            ...prev.stages.data,
            status: !retryStage || retryStage === 'data' ? (retryStage === 'data' ? 'retrying' : 'running') : prev.stages.data.status,
          },
          analysis: {
            ...prev.stages.analysis,
            status: !retryStage || retryStage === 'analysis' ? (retryStage === 'analysis' ? 'retrying' : 'running') : prev.stages.analysis.status,
          },
          risk: {
            ...prev.stages.risk,
            status: !retryStage || retryStage === 'risk' ? (retryStage === 'risk' ? 'retrying' : 'running') : prev.stages.risk.status,
          },
          recommendation: {
            ...prev.stages.recommendation,
            status: !retryStage || retryStage === 'recommendation' ? (retryStage === 'recommendation' ? 'retrying' : 'running') : prev.stages.recommendation.status,
          },
        },
      }));

      try {
        const resp = await fetch('/api/mission/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            missionId,
            calculationVersion,
            profile: compactProfile,
            retryStage: retryStage || undefined,
            existingOutputs: retryStage
              ? {
                  data: mission.stages.data.output,
                  analysis: mission.stages.analysis.output,
                  risk: mission.stages.risk.output,
                  recommendation: mission.stages.recommendation.output,
                }
              : undefined,
          }),
        });
        const data = (await resp.json()) as {
          ok: boolean;
          error?: string;
          missionId?: string;
          schemaVersion?: string;
          calculationVersion?: string;
          usedLlm?: boolean;
          modelName?: string | null;
          failedStage?: AgentStageName;
          outputs?: {
            data?: MissionState['stages']['data']['output'];
            analysis?: MissionState['stages']['analysis']['output'];
            risk?: MissionState['stages']['risk']['output'];
            recommendation?: MissionState['stages']['recommendation']['output'];
          };
          timings?: Partial<Record<AgentStageName, number>>;
          completedAt?: string;
        };
        const finishedAt = data.completedAt || new Date().toISOString();

        if (!resp.ok || !data.ok || !data.outputs) {
          const failedStage = data.failedStage || retryStage || 'data';
          const errMsg = data.error || `Mission failed at "${failedStage}" (${resp.status}).`;
          setMission((prev) => {
            const updateOne = <T,>(
              key: AgentStageName,
              cur: MissionState['stages']['data'] | MissionState['stages']['analysis'] | MissionState['stages']['risk'] | MissionState['stages']['recommendation'],
              out: T | undefined
            ) => {
              if (out) {
                return {
                  status: 'completed' as const,
                  attempts: cur.attempts + (retryStage === key || !retryStage ? 1 : 0),
                  durationMs: data.timings?.[key] ?? cur.durationMs,
                  error: null,
                  output: out,
                  updatedAt: finishedAt,
                };
              }
              if (key === failedStage) {
                return {
                  ...cur,
                  status: 'failed' as const,
                  attempts: cur.attempts + 1,
                  error: errMsg,
                  updatedAt: finishedAt,
                  output: cur.output as T | null,
                };
              }
              return {
                ...cur,
                status: cur.output ? ('completed' as const) : ('idle' as const),
                output: cur.output as T | null,
              };
            };
            return {
              ...prev,
              status: 'failed',
              failedStage,
              error: errMsg,
              stages: {
                data: updateOne('data', prev.stages.data, data.outputs?.data),
                analysis: updateOne('analysis', prev.stages.analysis, data.outputs?.analysis),
                risk: updateOne('risk', prev.stages.risk, data.outputs?.risk),
                recommendation: updateOne('recommendation', prev.stages.recommendation, data.outputs?.recommendation),
              },
            };
          });
          notify('Mission Halted', errMsg, 'error');
          return;
        }

        const nextMission: MissionState = {
          missionId: data.missionId || missionId,
          datasetId: activeDataset.meta.id,
          schemaVersion: data.schemaVersion || SCHEMA_VERSION,
          calculationVersion: data.calculationVersion || calculationVersion,
          status: 'completed',
          usedLlm: Boolean(data.usedLlm),
          modelName: data.modelName ?? null,
          startedAt: retryStage ? mission.startedAt || nowIso : nowIso,
          completedAt: finishedAt,
          failedStage: null,
          error: null,
          stages: {
            data: {
              status: 'completed',
              attempts: mission.stages.data.attempts + (!retryStage || retryStage === 'data' ? 1 : 0),
              durationMs: data.timings?.data ?? mission.stages.data.durationMs,
              error: null,
              output: data.outputs.data ?? mission.stages.data.output,
              updatedAt: finishedAt,
            },
            analysis: {
              status: 'completed',
              attempts: mission.stages.analysis.attempts + (!retryStage || retryStage === 'analysis' ? 1 : 0),
              durationMs: data.timings?.analysis ?? mission.stages.analysis.durationMs,
              error: null,
              output: data.outputs.analysis ?? mission.stages.analysis.output,
              updatedAt: finishedAt,
            },
            risk: {
              status: 'completed',
              attempts: mission.stages.risk.attempts + (!retryStage || retryStage === 'risk' ? 1 : 0),
              durationMs: data.timings?.risk ?? mission.stages.risk.durationMs,
              error: null,
              output: data.outputs.risk ?? mission.stages.risk.output,
              updatedAt: finishedAt,
            },
            recommendation: {
              status: 'completed',
              attempts: mission.stages.recommendation.attempts + (!retryStage || retryStage === 'recommendation' ? 1 : 0),
              durationMs: data.timings?.recommendation ?? mission.stages.recommendation.durationMs,
              error: null,
              output: data.outputs.recommendation ?? mission.stages.recommendation.output,
              updatedAt: finishedAt,
            },
          },
        };
        setMission(nextMission);
        appendAudit({
          datasetId: activeDataset.meta.id,
          datasetName: activeDataset.meta.name,
          type: 'run_committed',
          summary: `Mission ${nextMission.missionId} completed (${nextMission.calculationVersion})`,
          details: `4-agent pipeline (${nextMission.usedLlm ? nextMission.modelName || 'LLM' : 'deterministic validated'}) passed schema v${nextMission.schemaVersion}.`,
        });
        notify(
          '4-Agent Mission Complete',
          `Validated Data → Analysis → Risk → Recommendation (${nextMission.usedLlm ? 'AI + schema check' : 'deterministic'}).`,
          'success'
        );
      } catch (err) {
        const msg = (err as Error).message || 'Network error calling /api/mission/run.';
        setMission((prev) => ({
          ...prev,
          status: 'failed',
          failedStage: retryStage || 'data',
          error: msg,
        }));
        notify('Mission Error', msg, 'error');
      }
    },
    [activeDataset, compactProfile, mission, calculationVersion, appendAudit, notify]
  );

  const toggleScoringMethod = useCallback(
    (method: ScoringMethod) => {
      if (method === scoringMethod) return;
      setScoringMethod(method);
      setCalcVersionNum((v) => v + 1);
      setApprovedContract(null);
      if (activeDataset) {
        appendAudit({
          datasetId: activeDataset.meta.id,
          datasetName: activeDataset.meta.name,
          type: 'threshold_updated',
          summary: `Scoring method switched → ${method.toUpperCase()}`,
          details: `Incremented calculationVersion and recomputed Monte Carlo ranking (approval reset to Recommendation).`,
        });
      }
    },
    [scoringMethod, activeDataset, appendAudit]
  );

  const applyCriteriaWeightChanges = useCallback(
    (changes: ProposedWeightChange[], summary?: string) => {
      if (!activeDataset || !scoreResult || changes.length === 0) return;
      const base = (customCriteria && customCriteria.length > 0 ? customCriteria : scoreResult.criteria).map((c) => ({ ...c }));
      for (const ch of changes) {
        const target = base.find(
          (c) =>
            (ch.criterionId && c.id === ch.criterionId) ||
            c.columnName.toLowerCase() === ch.columnName.toLowerCase()
        );
        if (target) {
          target.weight = Math.max(0.01, Number(ch.newWeight) || target.weight);
          if (ch.direction) target.direction = ch.direction;
        }
      }
      const norm = normalizeWeights(base.map((c) => c.weight));
      const updated = base.map((c, idx) => ({ ...c, weight: norm[idx] }));
      const nextVer = `v${calcVersionNum + 1}`;
      setCustomCriteria(updated);
      setCalcVersionNum((v) => v + 1);
      setApprovedContract(null);
      appendAudit({
        datasetId: activeDataset.meta.id,
        datasetName: activeDataset.meta.name,
        type: 'threshold_updated',
        summary: summary || `Updated criteria weights (${calculationVersion} → ${nextVer})`,
        details: updated.map((c) => `${c.columnName}: ${(c.weight * 100).toFixed(1)}% (${c.direction})`).join(' · '),
      });
      notify('Weights Applied', `Recomputed ranking, sensitivity & Monte Carlo (${nextVer}).`, 'success');
    },
    [activeDataset, scoreResult, customCriteria, calcVersionNum, calculationVersion, appendAudit, notify]
  );

  const updateCriterionWeight = useCallback(
    (criterionId: string, newWeight: number) => {
      if (!scoreResult) return;
      const target = (customCriteria ?? scoreResult.criteria).find((c) => c.id === criterionId);
      if (!target) return;
      applyCriteriaWeightChanges(
        [{ criterionId, columnName: target.columnName, newWeight }],
        `Adjusted ${target.columnName} weight`
      );
    },
    [scoreResult, customCriteria, applyCriteriaWeightChanges]
  );

  const toggleCriterionDirection = useCallback(
    (criterionId: string) => {
      if (!scoreResult) return;
      const target = (customCriteria ?? scoreResult.criteria).find((c) => c.id === criterionId);
      if (!target) return;
      const nextDir = target.direction === 'benefit' ? 'cost' : 'benefit';
      applyCriteriaWeightChanges(
        [{ criterionId, columnName: target.columnName, direction: nextDir, newWeight: target.weight }],
        `Switched ${target.columnName} direction → ${nextDir}`
      );
    },
    [scoreResult, customCriteria, applyCriteriaWeightChanges]
  );

  const resetCustomCriteria = useCallback(() => {
    setCustomCriteria(null);
    setCalcVersionNum((v) => v + 1);
    setApprovedContract(null);
    notify('Criteria Reset', 'Restored Shannon entropy baseline weights.', 'info');
  }, [notify]);

  const approveDecisionContract = useCallback(
    async (approverNote: string) => {
      if (!activeDataset || !compactProfile || !scoreResult || !scoreResult.winner || !confidenceBreakdown) {
        return { ok: false, error: 'Run scoring with a valid winning alternative before approving.' };
      }
      const cleanNote = approverNote.trim() || 'Reviewed deterministic scoring, Monte Carlo stability, and holdout accuracy.';
      try {
        const contract = await sealDecisionContract({
          missionId: mission.missionId || `LOCAL-${compactProfile.fingerprint.slice(0, 8).toUpperCase()}`,
          schemaVersion: SCHEMA_VERSION,
          calculationVersion,
          datasetId: activeDataset.meta.id,
          datasetName: activeDataset.meta.name,
          datasetFingerprint: compactProfile.fingerprint,
          method: scoreResult.method,
          criteria: scoreResult.criteria.map((c) => ({
            columnName: c.columnName,
            label: c.label,
            direction: c.direction,
            weight: Math.round(c.weight * 10000) / 10000,
          })),
          fullRanking: scoreResult.ranking.map((r) => ({
            rank: r.rank,
            alternative: r.alternative,
            score: r.activeScore,
            rank1ProbabilityPct: r.rank1ProbabilityPct,
          })),
          selectedAlternative: scoreResult.winner.alternative,
          selectedScore: scoreResult.winner.activeScore,
          predictedOutput: {
            targetColumn: predictionReport?.targetColumn ?? null,
            value: predictionReport?.predictedValue ?? null,
            ciLower: predictionReport?.ciLower ?? null,
            ciUpper: predictionReport?.ciUpper ?? null,
            status: predictionReport?.status ?? 'Insufficient Data — N/A',
          },
          confidenceScorePct: confidenceBreakdown.overallPct,
          accuracyMetrics: {
            task: predictionReport?.task ?? 'insufficient',
            modelAccuracyPct: predictionReport?.modelAccuracyPct ?? null,
            rSquared: predictionReport?.rSquared ?? null,
            mae: predictionReport?.mae ?? null,
            rmse: predictionReport?.rmse ?? null,
            mape: predictionReport?.mape ?? null,
            f1: predictionReport?.f1 ?? null,
            validationBasis: predictionReport?.validationBasis ?? 'Not evaluated',
          },
          approverName: config.operatorName,
          approverNote: cleanNote,
          timestamp: new Date().toISOString(),
        });
        setApprovedContract(contract);
        appendAudit({
          datasetId: activeDataset.meta.id,
          datasetName: activeDataset.meta.name,
          type: 'run_committed',
          summary: `Approved Decision: ${contract.payload.selectedAlternative} (SHA-256 ${contract.sha256.slice(0, 12)}…)`,
          details: `Contract ${contract.id} · ${calculationVersion} · Conf ${confidenceBreakdown.overallPct}% · ${cleanNote}`,
        });
        notify('Decision Sealed (SHA-256)', `Approved ${contract.payload.selectedAlternative} with digest ${contract.sha256.slice(0, 10)}…`, 'success');
        return { ok: true, contract };
      } catch (err) {
        const msg = (err as Error).message || 'Failed to compute SHA-256 digest.';
        return { ok: false, error: msg };
      }
    },
    [activeDataset, compactProfile, scoreResult, confidenceBreakdown, mission.missionId, calculationVersion, predictionReport, config.operatorName, appendAudit, notify]
  );

  const purgeSession = useCallback(
    async (reason?: string) => {
      const toDelete = uploadedMetasRef.current.map((m) => m.id);
      for (const id of toDelete) {
        try {
          await deleteDatasetFromIdb(id);
        } catch {
          // continue cleanup
        }
      }
      setUploadedMetas([]);
      setMission(makeIdleMission(SAMPLE_DATASETS[0].id, 'v1'));
      setCustomCriteria(null);
      setCalcVersionNum(1);
      setApprovedContract(null);
      setForecastOverlay(null);
      setSelectedRowIndex(null);
      setFilters(emptyFilters());
      setRawSearchInput('');
      try {
        window.localStorage.removeItem(AGENT_CHAT_KEY);
      } catch {
        // ignore
      }
      const nextExp = Date.now() + sessionTtlMinutes * 60_000;
      setSessionExpiresAt(nextExp);
      setSessionRemainingSec(Math.round((nextExp - Date.now()) / 1000));
      try {
        window.localStorage.setItem(SESSION_TTL_KEY, JSON.stringify({ ttlMinutes: sessionTtlMinutes, expiresAt: nextExp }));
      } catch {
        // ignore
      }
      const fallback = getBuiltInDataset(SAMPLE_DATASETS[0].id);
      setActiveDataset(fallback);
      setConfig({
        version: 3,
        activeDatasetId: SAMPLE_DATASETS[0].id,
        operatorName: 'Operations Lead',
        datasetConfigs: {},
        auditLog: [
          {
            id: makeId('AUD'),
            timestamp: new Date().toISOString(),
            datasetId: SAMPLE_DATASETS[0].id,
            datasetName: SAMPLE_DATASETS[0].name,
            type: 'run_committed',
            summary: 'Session purged',
            details: reason || `Removed ${toDelete.length} uploaded dataset(s), cleared chat history, mission state, and contracts.`,
            actor: 'System',
          },
        ],
      });
      notify('Session Purged', reason || 'Cleared uploaded datasets, chat history, and sealed contracts.', 'info');
    },
    [sessionTtlMinutes, getBuiltInDataset, notify]
  );

  const setSessionTtl = useCallback((minutes: SessionTtlMinutes) => {
    const nextExp = Date.now() + minutes * 60_000;
    setSessionTtlMinutes(minutes);
    setSessionExpiresAt(nextExp);
    setSessionRemainingSec(minutes * 60);
    try {
      window.localStorage.setItem(SESSION_TTL_KEY, JSON.stringify({ ttlMinutes: minutes, expiresAt: nextExp }));
    } catch {
      // ignore
    }
  }, []);

  // Live session TTL ticker + automatic purge on expiry
  useEffect(() => {
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.round((sessionExpiresAt - Date.now()) / 1000));
      setSessionRemainingSec(remaining);
      if (remaining === 0) {
        void purgeSession(`Session TTL (${sessionTtlMinutes}m) expired — automatic purge completed.`);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sessionExpiresAt, sessionTtlMinutes, purgeSession]);

  const value: DecisionOsContextValue = {
    datasetMetas,
    activeDataset,
    activeDatasetConfig,
    loadingDataset,
    ingestProgress,
    ingestError,
    clearIngestError: () => setIngestError(null),
    effectiveRules,
    synthesizedCharts,
    hiddenChartsCount,
    evaluation,
    filters,
    rawSearchInput,
    setRawSearchInput,
    hasActiveFilters,
    auditLog: config.auditLog,
    toggleCategoryFilter,
    setTimeRangeFilter,
    setNumericRangeFilter,
    setStatusFilter,
    clearAllFilters,
    switchDataset,
    ingestFile,
    deleteUploadedDataset,
    setColumnRole,
    toggleDropColumn,
    updateRule,
    resetRulesToAuto,
    commitRun,
    applyRowOverride,
    clearRowOverride,
    updateChartPref,
    restoreHiddenCharts,
    selectedRowIndex,
    openRowDrawer: (rowIndex) => setSelectedRowIndex(rowIndex),
    closeRowDrawer: () => setSelectedRowIndex(null),
    forecastOverlay,
    setForecastOverlay,
    clearForecastOverlay,
    logAgentDecision,
    compactProfile,
    mission,
    scoringMethod,
    calculationVersion,
    customCriteria,
    scoreResult,
    predictionReport,
    confidenceBreakdown,
    analyticsBusy,
    approvedContract,
    operatorName: config.operatorName,
    runMission,
    toggleScoringMethod,
    applyCriteriaWeightChanges,
    updateCriterionWeight,
    toggleCriterionDirection,
    resetCustomCriteria,
    approveDecisionContract,
    sessionTtlMinutes,
    sessionRemainingSec,
    setSessionTtl,
    purgeSession,
  };

  return <DecisionOsContext.Provider value={value}>{children}</DecisionOsContext.Provider>;
};

export function useDecisionOs(): DecisionOsContextValue {
  const ctx = useContext(DecisionOsContext);
  if (!ctx) throw new Error('useDecisionOs must be used inside DecisionOsProvider.');
  return ctx;
}
