import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { buildColumnarAndProfile } from '../services/columnarEngine.ts';
import { ColumnarDataset, DatasetMeta } from '../types/engine.ts';

interface IngestTextMessage {
  type: 'INGEST_TEXT';
  requestId: string;
  id: string;
  name: string;
  format: 'csv' | 'json' | 'ndjson' | 'builtin';
  sizeBytes: number;
  text: string;
  isBuiltIn?: boolean;
  description?: string;
}

interface IngestBinaryMessage {
  type: 'INGEST_BINARY';
  requestId: string;
  id: string;
  name: string;
  format: 'xlsx';
  sizeBytes: number;
  buffer: ArrayBuffer;
  isBuiltIn?: boolean;
  description?: string;
}

type IngestMessage = IngestTextMessage | IngestBinaryMessage;

interface WorkerProgress {
  type: 'progress';
  requestId: string;
  pct: number;
  stage: string;
}

interface WorkerResult {
  type: 'complete';
  requestId: string;
  dataset: ColumnarDataset;
}

interface WorkerError {
  type: 'error';
  requestId: string;
  error: string;
}

const ctx = self as unknown as {
  onmessage: (event: MessageEvent<IngestMessage>) => void;
  postMessage: (msg: WorkerProgress | WorkerResult | WorkerError, transfer?: Transferable[]) => void;
};

function emitProgress(requestId: string, pct: number, stage: string) {
  ctx.postMessage({ type: 'progress', requestId, pct: Math.min(99, Math.max(0, Math.round(pct))), stage });
}

function parseCsvText(text: string, requestId: string): { rows: Record<string, unknown>[]; columns: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const rows: Record<string, unknown>[] = [];
  let columns: string[] = [];
  const totalLen = Math.max(1, text.length);

  Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    chunkSize: 1024 * 1024 * 1.5, // 1.5MB streaming chunks
    chunk: (results: Papa.ParseResult<Record<string, unknown>>) => {
      if (columns.length === 0 && results.meta.fields) {
        columns = results.meta.fields.map((f) => f.trim()).filter(Boolean);
      }
      if (results.errors && results.errors.length > 0 && warnings.length < 15) {
        for (const err of results.errors) {
          if (warnings.length >= 15) break;
          warnings.push(`Row ${(err.row ?? 0) + 1}: ${err.message}`);
        }
      }
      for (let i = 0; i < results.data.length; i++) {
        rows.push(results.data[i]);
      }
      const cursor = results.meta.cursor ?? 0;
      emitProgress(requestId, 5 + (cursor / totalLen) * 38, `Parsing CSV (${rows.length.toLocaleString()} rows)...`);
    },
    complete: () => {
      // Chunked parse finished
    },
  });

  return { rows, columns, warnings };
}

function parseJsonText(text: string, requestId: string): { rows: Record<string, unknown>[]; columns: string[]; warnings: string[] } {
  emitProgress(requestId, 15, 'Parsing JSON payload...');
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`Malformed JSON: ${(err as Error).message}`);
  }

  let rawRows: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawRows = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const arrayKey = Object.keys(obj).find((k) => Array.isArray(obj[k]));
    if (arrayKey) {
      rawRows = obj[arrayKey] as unknown[];
      warnings.push(`Extracted array from top-level key "${arrayKey}".`);
    } else {
      rawRows = [obj];
      warnings.push('Input JSON was a single object; wrapped as a 1-row dataset.');
    }
  } else {
    throw new Error('JSON must be an array of objects or an object containing a data array.');
  }

  const rows: Record<string, unknown>[] = [];
  const colSet = new Set<string>();
  for (let i = 0; i < rawRows.length; i++) {
    const item = rawRows[i];
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      rows.push(rec);
      if (i < 500 || colSet.size < 60) {
        Object.keys(rec).forEach((k) => colSet.add(k));
      }
    } else if (warnings.length < 10) {
      warnings.push(`Skipped non-object record at index ${i}.`);
    }
    if (i % 5000 === 0 && rawRows.length > 5000) {
      emitProgress(requestId, 20 + (i / rawRows.length) * 24, `Normalizing JSON (${i.toLocaleString()} rows)...`);
    }
  }

  return { rows, columns: Array.from(colSet), warnings };
}

function parseNdjsonText(text: string, requestId: string): { rows: Record<string, unknown>[]; columns: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const rows: Record<string, unknown>[] = [];
  const colSet = new Set<string>();
  const lines = text.split(/\r?\n/);
  const total = Math.max(1, lines.length);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        rows.push(parsed as Record<string, unknown>);
        if (rows.length <= 500 || colSet.size < 60) {
          Object.keys(parsed).forEach((k) => colSet.add(k));
        }
      } else if (warnings.length < 15) {
        warnings.push(`Line ${i + 1}: expected JSON object.`);
      }
    } catch {
      if (warnings.length < 15) {
        warnings.push(`Line ${i + 1}: malformed JSON line skipped.`);
      }
    }
    if (i % 5000 === 0) {
      emitProgress(requestId, 5 + (i / total) * 38, `Parsing NDJSON (${rows.length.toLocaleString()} rows)...`);
    }
  }

  return { rows, columns: Array.from(colSet), warnings };
}

function parseXlsxBuffer(buffer: ArrayBuffer, requestId: string): { rows: Record<string, unknown>[]; columns: string[]; warnings: string[] } {
  emitProgress(requestId, 12, 'Reading Excel workbook...');
  const warnings: string[] = [];
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch (err) {
    throw new Error(`Malformed XLSX/XLS workbook: ${(err as Error).message}`);
  }
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Workbook contains no worksheets.');
  }
  if (workbook.SheetNames.length > 1) {
    warnings.push(`Loaded first sheet "${sheetName}" (${workbook.SheetNames.length} sheets detected).`);
  }
  const sheet = workbook.Sheets[sheetName];
  emitProgress(requestId, 28, `Extracting sheet "${sheetName}"...`);
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: false,
  });
  const colSet = new Set<string>();
  for (let i = 0; i < Math.min(jsonRows.length, 500); i++) {
    Object.keys(jsonRows[i] || {}).forEach((k) => {
      const clean = k.trim();
      if (clean && !clean.startsWith('__EMPTY')) colSet.add(k);
    });
  }
  const columns = Array.from(colSet);
  emitProgress(requestId, 42, `Parsed ${jsonRows.length.toLocaleString()} Excel rows...`);
  return { rows: jsonRows, columns, warnings };
}

ctx.onmessage = (event) => {
  const msg = event.data;
  if (msg.type !== 'INGEST_TEXT' && msg.type !== 'INGEST_BINARY') return;

  try {
    const { requestId, format, id, name, sizeBytes, isBuiltIn, description } = msg;

    let parsed: { rows: Record<string, unknown>[]; columns: string[]; warnings: string[] };
    if (msg.type === 'INGEST_BINARY') {
      if (!msg.buffer || msg.buffer.byteLength === 0) {
        throw new Error('Excel file buffer is empty.');
      }
      parsed = parseXlsxBuffer(msg.buffer, requestId);
    } else {
      const { text } = msg;
      if (!text || !text.trim()) {
        throw new Error('Input file is empty.');
      }
      if (format === 'csv' || format === 'builtin') {
        parsed = parseCsvText(text, requestId);
      } else if (format === 'ndjson') {
        parsed = parseNdjsonText(text, requestId);
      } else {
        parsed = parseJsonText(text, requestId);
      }
    }

    if (parsed.rows.length === 0) {
      throw new Error('No valid data rows were parsed from this file.');
    }
    if (parsed.columns.length === 0) {
      throw new Error('No columns could be detected in this file.');
    }

    const { columnNames, vectors, profile } = buildColumnarAndProfile(
      parsed.rows,
      parsed.columns,
      parsed.warnings,
      (pct, stage) => emitProgress(requestId, pct, stage)
    );

    const meta: DatasetMeta = {
      id,
      name,
      sourceFormat: format,
      description,
      sizeBytes,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      importedAt: new Date().toISOString(),
      isBuiltIn: Boolean(isBuiltIn),
    };

    const dataset: ColumnarDataset = {
      meta,
      columnNames,
      vectors,
      profile,
    };

    // Collect transferable ArrayBuffers for zero-copy handoff to main thread
    const transfer: Transferable[] = [];
    for (const vec of vectors) {
      if (vec.kind === 'dictionary') {
        transfer.push(vec.codes.buffer);
      } else {
        transfer.push(vec.data.buffer);
      }
    }

    ctx.postMessage({ type: 'complete', requestId, dataset }, transfer);
  } catch (err) {
    ctx.postMessage({
      type: 'error',
      requestId: msg.requestId,
      error: (err as Error).message || 'Failed to parse and profile dataset.',
    });
  }
};
