import { ColumnProfile, ColumnType, DataQualityReport, Dataset, DatasetVersion } from '../types/index.ts';
import { sanitizeHeader, sanitizeParsedRows } from './fileParser.ts';
import { safeDivide, safePct, safeNumber, getDiagnosticLogs } from './debugEngine.ts';

export function inferColumnType(values: any[]): ColumnType {
  const nonNull = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (nonNull.length === 0) return 'string';

  let intCount = 0;
  let floatCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const val of nonNull) {
    if (typeof val === 'boolean' || String(val).toLowerCase() === 'true' || String(val).toLowerCase() === 'false') {
      boolCount++;
      continue;
    }
    if (typeof val === 'number') {
      if (Number.isInteger(val)) intCount++;
      else floatCount++;
      continue;
    }
    const strVal = String(val).trim();
    const cleanNum = strVal.replace(/^[$\s]+/, '').replace(/,/g, '');
    if (!isNaN(Number(cleanNum)) && cleanNum !== '' && !isNaN(parseFloat(cleanNum))) {
      if (Number.isInteger(Number(cleanNum)) && !cleanNum.includes('.')) intCount++;
      else floatCount++;
      continue;
    }
    // Date check (YYYY-MM-DD or valid date string)
    if (strVal.match(/^\d{4}-\d{2}(-\d{2})?/) || (!isNaN(Date.parse(strVal)) && strVal.length > 5 && isNaN(Number(strVal)))) {
      dateCount++;
      continue;
    }
  }

  const threshold = nonNull.length * 0.75;
  if (boolCount >= threshold) return 'boolean';
  if (intCount >= threshold) return 'integer';
  if (floatCount + intCount >= threshold) return 'float';
  if (dateCount >= threshold) return 'datetime';

  const distinct = new Set(nonNull.map(String)).size;
  if (distinct > 1 && distinct <= Math.min(15, Math.ceil(nonNull.length * 0.4))) {
    return 'categorical';
  }
  if (distinct === nonNull.length && nonNull.length > 3) {
    return 'id';
  }

  return 'string';
}

export function profileColumn(name: string, rawValues: any[]): ColumnProfile {
  const totalCount = rawValues.length;
  const nullValues = rawValues.filter((v) => v === null || v === undefined || v === '');
  const nullCount = nullValues.length;
  const nullPercentage = safePct(nullCount, totalCount, 0);
  const nonNull = rawValues.filter((v) => v !== null && v !== undefined && v !== '');
  const distinctSet = new Set(nonNull.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))));
  const distinctCount = distinctSet.size;

  const inferredType = inferColumnType(rawValues);
  const isNumeric = inferredType === 'integer' || inferredType === 'float';
  const isDate = inferredType === 'datetime';
  const isCategorical = inferredType === 'categorical';
  const isIdCandidate = inferredType === 'id';

  let min: any = undefined;
  let max: any = undefined;
  let mean: number | undefined = undefined;
  let median: number | undefined = undefined;
  let stdDev: number | undefined = undefined;

  if (isNumeric && nonNull.length > 0) {
    const numValues = nonNull
      .map((v) => {
        if (typeof v === 'number') return v;
        const c = String(v).trim().replace(/^[$\s]+/, '').replace(/,/g, '');
        return Number(c);
      })
      .filter((v) => !isNaN(v) && isFinite(v))
      .sort((a, b) => a - b);
    if (numValues.length > 0) {
      min = numValues[0];
      max = numValues[numValues.length - 1];
      const sum = numValues.reduce((acc, curr) => acc + curr, 0);
      mean = safeDivide(sum, numValues.length, 0);
      const mid = Math.floor(numValues.length / 2);
      median = numValues.length % 2 !== 0 ? numValues[mid] : safeDivide(numValues[mid - 1] + numValues[mid], 2, 0);
      const variance = safeDivide(
        numValues.reduce((acc, curr) => acc + Math.pow(curr - (mean || 0), 2), 0),
        numValues.length,
        0
      );
      stdDev = Math.sqrt(variance);
    }
  } else if (isDate && nonNull.length > 0) {
    const dateValues = nonNull
      .map((v) => {
        const t = new Date(v).getTime();
        return isNaN(t) ? null : t;
      })
      .filter((t): t is number => t !== null)
      .sort((a, b) => a - b);
    if (dateValues.length > 0) {
      try {
        min = new Date(dateValues[0]).toISOString().split('T')[0];
        max = new Date(dateValues[dateValues.length - 1]).toISOString().split('T')[0];
      } catch {
        min = String(nonNull[0]);
        max = String(nonNull[nonNull.length - 1]);
      }
    }
  }

  return {
    name,
    inferredType,
    totalCount,
    nullCount,
    nullPercentage,
    distinctCount,
    sampleValues: nonNull.slice(0, 5),
    min,
    max,
    mean,
    median,
    stdDev,
    isNumeric,
    isDate,
    isCategorical,
    isIdCandidate,
  };
}

export function profileDataset(rawData: Record<string, any>[]): { columns: ColumnProfile[]; qualityReport: DataQualityReport } {
  const data = sanitizeParsedRows(rawData);
  if (!data || data.length === 0) {
    return {
      columns: [],
      qualityReport: {
        overallScore: 100,
        totalRows: 0,
        totalColumns: 0,
        missingCellsCount: 0,
        missingCellsPercentage: 0,
        duplicateRowsCount: 0,
        duplicateRowsPercentage: 0,
        memoryUsageKb: 0,
        warnings: ['Dataset is empty'],
        systemDiagnostics: getDiagnosticLogs(),
      },
    };
  }

  const columnNames = Object.keys(data[0] || {});
  const columns: ColumnProfile[] = columnNames.map((colName) => {
    const values = data.map((row) => row[colName]);
    return profileColumn(colName, values);
  });

  const totalRows = data.length;
  const totalColumns = columnNames.length;
  const totalCells = totalRows * totalColumns;

  let missingCellsCount = 0;
  columns.forEach((c) => {
    missingCellsCount += c.nullCount;
  });
  const missingCellsPercentage = safePct(missingCellsCount, totalCells, 0);

  // Duplicate rows check
  const rowSignatures = new Set<string>();
  let duplicateRowsCount = 0;
  data.forEach((row) => {
    const sig = JSON.stringify(row);
    if (rowSignatures.has(sig)) {
      duplicateRowsCount++;
    } else {
      rowSignatures.add(sig);
    }
  });
  const duplicateRowsPercentage = safePct(duplicateRowsCount, totalRows, 0);

  // Approx memory calculation in KB
  const memoryUsageKb = Math.round((JSON.stringify(data).length * 2) / 1024);

  const warnings: string[] = [];
  if (missingCellsPercentage > 0) {
    warnings.push(`${missingCellsPercentage.toFixed(1)}% of total data cells are missing or null.`);
  }
  if (duplicateRowsCount > 0) {
    warnings.push(`${duplicateRowsCount} duplicate record(s) detected.`);
  }
  columns.forEach((col) => {
    if (col.nullPercentage > 10) {
      warnings.push(`Column '${col.name}' has high null rate (${col.nullPercentage.toFixed(1)}%).`);
    }
  });

  // Quality score formula: 100 - (missingPct * 1.5 + duplicatePct * 2)
  let qualityScore = Math.max(0, Math.min(100, Math.round(100 - (missingCellsPercentage * 1.5 + duplicateRowsPercentage * 2))));
  if (warnings.length === 0) {
    warnings.push('All column schemas validated. No structural integrity defects.');
  }

  const qualityReport: DataQualityReport = {
    overallScore: qualityScore,
    totalRows,
    totalColumns,
    missingCellsCount,
    missingCellsPercentage,
    duplicateRowsCount,
    duplicateRowsPercentage,
    memoryUsageKb,
    warnings,
    systemDiagnostics: getDiagnosticLogs(),
  };

  return { columns, qualityReport };
}

export function createDatasetFromData(
  id: string,
  name: string,
  description: string,
  category: Dataset['category'],
  data: Record<string, any>[],
  ttlMinutes?: number
): Dataset {
  const { columns, qualityReport } = profileDataset(data);
  const versionId = `${id}-v1`;

  const initialVersion: DatasetVersion = {
    id: versionId,
    datasetId: id,
    versionNumber: 1,
    createdAt: new Date().toISOString(),
    rowCount: data.length,
    columnCount: columns.length,
    columns,
    qualityReport,
    data,
    sourceType: 'synthetic',
  };

  const now = Date.now();
  const autoDeleteEnabled = typeof ttlMinutes === 'number' && ttlMinutes > 0;
  const expiresAt = autoDeleteEnabled ? new Date(now + ttlMinutes * 60 * 1000).toISOString() : undefined;

  return {
    id,
    name,
    description,
    currentVersionId: versionId,
    versions: [initialVersion],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    category,
    ttlMinutes: autoDeleteEnabled ? ttlMinutes : undefined,
    expiresAt,
    autoDeleteEnabled,
  };
}
