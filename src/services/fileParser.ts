import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { addDiagnosticEntry } from './debugEngine.ts';

export interface ParseResult {
  data: Record<string, any>[];
  fileName: string;
  rowCount: number;
  columnCount: number;
}

/**
 * Sanitize a column header string by removing non-printable characters,
 * replacement characters, and excess whitespace.
 */
export function sanitizeHeader(header: string, index: number): string {
  if (!header || typeof header !== 'string') {
    return `Column_${index + 1}`;
  }

  // Remove control chars, unicode replacement character (\uFFFD), BOM (\uFEFF), XML markers
  let cleaned = header
    .replace(/^\uFEFF/, '')
    .replace(/[\x00-\x1F\x7F-\x9F\uFFFD\uFEFF]/g, '')
    .replace(/\[Content_Types\]\.xml/gi, '')
    .replace(/_rels\/\.rels/gi, '')
    .replace(/xl\/worksheets\/sheet\d+\.xml/gi, '')
    .trim();

  // If after cleaning it is empty or looks like garbage
  if (!cleaned || cleaned.length === 0 || /^[^a-zA-Z0-9]+$/.test(cleaned)) {
    return `Column_${index + 1}`;
  }

  return cleaned;
}

/**
 * Sanitize raw rows of data:
 * - Cleans headers
 * - Parses numeric values ($1,234.50, 25%, -30.5)
 * - Strips binary/unprintable characters from strings
 * - Drops completely empty or corrupted rows
 */
export function sanitizeParsedRows(rawRows: Record<string, any>[]): Record<string, any>[] {
  if (!rawRows || rawRows.length === 0) return [];

  // Identify all keys across rows
  const allKeys = new Set<string>();
  rawRows.forEach((row) => {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((k) => allKeys.add(k));
    }
  });

  const keyMap = new Map<string, string>();
  let idx = 0;
  allKeys.forEach((key) => {
    const cleanKey = sanitizeHeader(key, idx++);
    keyMap.set(key, cleanKey);
  });

  const cleanRows: Record<string, any>[] = [];

  for (let rowIndex = 0; rowIndex < rawRows.length; rowIndex++) {
    const row = rawRows[rowIndex];
    if (!row || typeof row !== 'object') {
      addDiagnosticEntry(
        'DATA_PARSING_ERROR',
        'warning',
        'FileParser',
        `Isolated non-object row at index ${rowIndex}. Replacing with clean default empty structure.`
      );
      continue;
    }

    const newRow: Record<string, any> = {};
    let hasValidValues = false;

    for (const [key, val] of Object.entries(row)) {
      const cleanKey = keyMap.get(key) || sanitizeHeader(key, 0);

      // Discard obvious binary/zip artifact keys
      if (/PK[\x00-\x20]|\[Content_Types\]|xl\/workbook/i.test(cleanKey)) {
        continue;
      }

      if (val === null || val === undefined || val === '') {
        newRow[cleanKey] = '';
        continue;
      }

      if (typeof val === 'number') {
        if (isNaN(val) || !isFinite(val)) {
          addDiagnosticEntry(
            'DIVIDE_BY_ZERO_SAFEGUARD',
            'info',
            'FileParser',
            `Replaced non-finite numeric value at row ${rowIndex}, column '${cleanKey}' with safe default 0`
          );
          newRow[cleanKey] = 0;
        } else {
          newRow[cleanKey] = val;
        }
        hasValidValues = true;
        continue;
      }

      if (typeof val === 'boolean') {
        newRow[cleanKey] = val;
        hasValidValues = true;
        continue;
      }

      if (typeof val === 'string') {
        // Strip control characters, trailing whitespace, and unprintable replacement symbols (\uFFFD)
        const cleanStr = val.replace(/[\x00-\x1F\x7F-\x9F\uFFFD]/g, '').trim();

        if (cleanStr === '') {
          newRow[cleanKey] = '';
          continue;
        }

        // Check if string represents a formatted number (e.g. $1,234.50 or (500) or 25%)
        let numCandidate = cleanStr;
        let isNegativeParen = false;
        if (numCandidate.startsWith('(') && numCandidate.endsWith(')')) {
          isNegativeParen = true;
          numCandidate = numCandidate.slice(1, -1);
        }

        const normalizedNumStr = numCandidate
          .replace(/^[$\s€£¥]+/, '')
          .replace(/[%\s]+$/, '')
          .replace(/,/g, '')
          .trim();

        if (
          normalizedNumStr !== '' &&
          !isNaN(Number(normalizedNumStr)) &&
          !isNaN(parseFloat(normalizedNumStr)) &&
          !/^\d{4}-\d{2}/.test(cleanStr) // Don't parse ISO dates as numbers
        ) {
          let numVal = Number(normalizedNumStr);
          if (isNegativeParen) numVal = -numVal;
          if (isNaN(numVal) || !isFinite(numVal)) {
            numVal = 0;
          }
          newRow[cleanKey] = numVal;
        } else {
          newRow[cleanKey] = cleanStr;
        }
        hasValidValues = true;
      } else {
        newRow[cleanKey] = String(val);
        hasValidValues = true;
      }
    }

    if (hasValidValues && Object.keys(newRow).length > 0) {
      cleanRows.push(newRow);
    }
  }

  return cleanRows;
}

/**
 * Universal file parser supporting:
/**
 * Validates magic bytes for incoming files to detect malicious disguised binaries,
 * executables, or corrupted payload archives.
 */
export async function validateFileMagicBytes(file: File): Promise<{
  isValid: boolean;
  detectedType: 'excel_zip' | 'compound_binary' | 'json' | 'text_csv' | 'executable_blocked' | 'unknown_binary';
  reason?: string;
}> {
  const headerSlice = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(headerSlice);

  // 1. Detect dangerous binary executables disguised as data files
  // 'MZ' (DOS/PE executable), ELF (\x7FELF), Mach-O (\xFE\xED\xFA\xCE / \xCF\xFA\xED\xFE)
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return { isValid: false, detectedType: 'executable_blocked', reason: 'Blocked Windows PE/DOS executable payload (MZ header).' };
  }
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    return { isValid: false, detectedType: 'executable_blocked', reason: 'Blocked Linux ELF executable payload.' };
  }
  if (
    (bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa && (bytes[3] === 0xce || bytes[3] === 0xcf)) ||
    (bytes[0] === 0xcf && bytes[1] === 0xfa && bytes[2] === 0xed && bytes[3] === 0xfe)
  ) {
    return { isValid: false, detectedType: 'executable_blocked', reason: 'Blocked Mach-O executable payload.' };
  }

  // 2. PK\x03\x04 Zip container (Used by modern Office OpenXML .xlsx, .xlsm, .ods)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return { isValid: true, detectedType: 'excel_zip' };
  }

  // 3. OLE / Compound Document format (Old Excel .xls format: \xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return { isValid: true, detectedType: 'compound_binary' };
  }

  // 4. Check for binary null-byte density in text candidate
  let nullByteCount = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0x00) nullByteCount++;
  }
  if (nullByteCount > 2) {
    return { isValid: false, detectedType: 'unknown_binary', reason: 'File contains unprintable binary null bytes and is not a valid text dataset.' };
  }

  // 5. Check if starts with JSON markers: '{' (0x7B) or '[' (0x5B)
  const trimmedFirstByte = bytes.find((b) => b !== 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d);
  if (trimmedFirstByte === 0x7b || trimmedFirstByte === 0x5b) {
    return { isValid: true, detectedType: 'json' };
  }

  return { isValid: true, detectedType: 'text_csv' };
}

/**
 * Universal file parser supporting:
 * - Excel (.xlsx, .xls, .xlsm, .xlsb, .ods)
 * - CSV / TSV / TXT
 * - JSON
 * - Hardened magic byte validation and disguised executable filtering
 */
export async function parseUploadedFile(file: File): Promise<ParseResult> {
  const fileName = file.name;
  const lowerName = fileName.toLowerCase();

  // Validate magic bytes before reading full payload
  const magicValidation = await validateFileMagicBytes(file);
  if (!magicValidation.isValid) {
    addDiagnosticEntry(
      'MAGIC_BYTE_MISMATCH',
      'critical',
      'FileParser::MagicByteValidator',
      `Blocked file '${fileName}': ${magicValidation.reason}`,
      { fileName, detectedType: magicValidation.detectedType, fileSize: file.size }
    );
    throw new Error(magicValidation.reason || 'Invalid file format: potential executable or corrupted binary rejected.');
  }

  // 1. Excel / Zip or Compound binary spreadsheet
  const isExcelExt =
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.ods') ||
    lowerName.endsWith('.xlsm') ||
    lowerName.endsWith('.xlsb');

  if (isExcelExt || magicValidation.detectedType === 'excel_zip' || magicValidation.detectedType === 'compound_binary') {
    if (!isExcelExt && !lowerName.endsWith('.zip')) {
      addDiagnosticEntry(
        'MAGIC_BYTE_MISMATCH',
        'warning',
        'FileParser',
        `File '${fileName}' has extension '${fileName.split('.').pop()}' but contains Excel/Zip magic bytes. Parsing via XLSX engine.`,
        { fileName, detectedType: magicValidation.detectedType }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Excel workbook contains no sheets.');
    }
    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
      defval: '',
      raw: false,
    });

    const sanitizedData = sanitizeParsedRows(rawRows);
    if (sanitizedData.length === 0) {
      throw new Error('No valid tabular records found in Excel sheet.');
    }

    const columnCount = Object.keys(sanitizedData[0] || {}).length;
    return {
      data: sanitizedData,
      fileName,
      rowCount: sanitizedData.length,
      columnCount,
    };
  }

  // 2. JSON files
  if (lowerName.endsWith('.json') || magicValidation.detectedType === 'json') {
    const text = await file.text();
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch (jsonErr: any) {
      throw new Error(`Invalid JSON syntax in file '${fileName}': ${jsonErr?.message || jsonErr}`);
    }

    const rawRows = Array.isArray(parsed) ? parsed : [parsed];
    const sanitizedData = sanitizeParsedRows(rawRows);
    if (sanitizedData.length === 0) {
      throw new Error('No valid records found in JSON file.');
    }
    return {
      data: sanitizedData,
      fileName,
      rowCount: sanitizedData.length,
      columnCount: Object.keys(sanitizedData[0] || {}).length,
    };
  }

  // 3. CSV / Delimited Text via PapaParse with text fallback
  const textContent = await file.text();

  // Guard against mislabeled zip containers in text stream
  if (textContent.startsWith('PK\x03\x04') || textContent.includes('[Content_Types].xml')) {
    addDiagnosticEntry(
      'MAGIC_BYTE_MISMATCH',
      'warning',
      'FileParser',
      `File '${fileName}' has text extension but contains XML/ZIP container marks. Routing to XLSX engine.`,
      { fileName }
    );
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '', raw: false });
    const sanitizedData = sanitizeParsedRows(rawRows);
    return {
      data: sanitizedData,
      fileName,
      rowCount: sanitizedData.length,
      columnCount: Object.keys(sanitizedData[0] || {}).length,
    };
  }

  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, any>>(textContent, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h, idx) => sanitizeHeader(h, idx),
      complete: (results) => {
        if (results.data && results.data.length > 0) {
          const sanitizedData = sanitizeParsedRows(results.data);
          if (sanitizedData.length === 0) {
            reject(new Error('Parsed CSV contained no valid records.'));
            return;
          }
          resolve({
            data: sanitizedData,
            fileName,
            rowCount: sanitizedData.length,
            columnCount: Object.keys(sanitizedData[0] || {}).length,
          });
        } else {
          reject(new Error('The CSV file is empty or could not be parsed.'));
        }
      },
      error: (err) => {
        reject(new Error(err.message));
      },
    });
  });
}
