import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export interface ParsedFileResult {
  name: string;
  byteSize: number;
  records: Record<string, unknown>[];
  format: 'csv' | 'xlsx' | 'json' | 'ndjson';
}

export async function parseLocalDatasetFile(file: File): Promise<ParsedFileResult> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Dataset';

  if (lower.endsWith('.csv')) {
    const rawText = await file.text();
    const text = rawText.replace(/^\uFEFF/, '');
    let unnamedIdx = 0;
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      transformHeader: (header) => {
        const cleanHeader = header.replace(/^\uFEFF/, '').trim();
        if (!cleanHeader) {
          unnamedIdx += 1;
          return `column_${unnamedIdx}`;
        }
        return cleanHeader;
      },
    });
    if (parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new Error(`CSV parse error: ${parsed.errors[0].message}`);
    }
    const clean = (parsed.data || []).filter((r) => r && Object.keys(r).length > 0);
    if (clean.length === 0) throw new Error('The uploaded CSV file contains no data rows.');
    return { name: baseName, byteSize: file.size, records: clean, format: 'csv' };
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('Excel workbook contains no sheets.');
    const ws = wb.Sheets[firstSheet];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null });
    if (rows.length === 0) throw new Error('The first sheet of the Excel file contains no data rows.');
    return { name: baseName, byteSize: file.size, records: rows, format: 'xlsx' };
  }

  if (lower.endsWith('.json')) {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Malformed JSON file. Ensure valid JSON array or object structure.');
    }
    let rows: unknown[] = [];
    if (Array.isArray(parsed)) rows = parsed;
    else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const arrKey = Object.keys(obj).find((k) => Array.isArray(obj[k]));
      rows = arrKey ? (obj[arrKey] as unknown[]) : [obj];
    }
    const clean = rows.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object' && !Array.isArray(r)));
    if (clean.length === 0) throw new Error('JSON file must contain an array of record objects.');
    return { name: baseName, byteSize: file.size, records: clean, format: 'json' };
  }

  if (lower.endsWith('.ndjson')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const clean: Record<string, unknown>[] = [];
    for (let i = 0; i < lines.length; i++) {
      try {
        const obj = JSON.parse(lines[i]);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) clean.push(obj as Record<string, unknown>);
      } catch {
        throw new Error(`Malformed NDJSON on line ${i + 1}.`);
      }
    }
    if (clean.length === 0) throw new Error('NDJSON file contains no valid JSON record lines.');
    return { name: baseName, byteSize: file.size, records: clean, format: 'ndjson' };
  }

  throw new Error('Unsupported file type. Please upload CSV, XLSX, JSON, or NDJSON.');
}
