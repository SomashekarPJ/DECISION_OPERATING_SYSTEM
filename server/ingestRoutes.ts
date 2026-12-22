import express, { Request, Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import { logStructured, recordTtlPurge } from './observability.ts';

// 100 GiB hard ingestion quota
export const QUOTA_TOTAL_BYTES = 100 * 1024 * 1024 * 1024;
const ALLOWED_TTLS = new Set([15, 30, 60, 120]);
const ALLOWED_EXTENSIONS = new Set(['.csv', '.xlsx', '.xls', '.json', '.ndjson']);

interface UploadSession {
  uploadId: string;
  datasetId: string;
  fileName: string;
  mimeType: string;
  expectedBytes: number;
  receivedBytes: number;
  chunkCount: number;
  ttlMinutes: number;
  createdAt: number;
  expiresAt: number;
  status: 'uploading' | 'active';
  rowCount?: number;
  fingerprint?: string;
}

interface StoredContractMeta {
  id: string;
  sha256: string;
  datasetId: string;
  datasetName: string;
  sealedAt: string;
}

const sessions = new Map<string, UploadSession>();
// Sealed contracts are retained even when raw datasets expire or are purged
const sealedContractsRegistry = new Map<string, StoredContractMeta>();

function computeUsedBytes(): number {
  const now = Date.now();
  let sum = 0;
  for (const s of sessions.values()) {
    if (s.expiresAt > now) {
      sum += s.status === 'active' ? s.receivedBytes : Math.max(s.receivedBytes, s.expectedBytes);
    }
  }
  return sum;
}

export function sweepExpiredSessions(correlationId?: string): number {
  const now = Date.now();
  let removed = 0;
  try {
    for (const [id, s] of sessions.entries()) {
      if (s.expiresAt <= now) {
        sessions.delete(id);
        removed++;
      }
    }
    if (removed > 0) {
      recordTtlPurge(removed, false, correlationId);
    }
  } catch {
    recordTtlPurge(0, true, correlationId);
  }
  return removed;
}

export function forceExpireSessionForTests(idOrDatasetId: string) {
  for (const s of sessions.values()) {
    if (s.uploadId === idOrDatasetId || s.datasetId === idOrDatasetId) {
      s.expiresAt = Date.now() - 1000;
    }
  }
}

// Periodic background TTL sweep every 30 seconds
const sweepInterval = setInterval(() => {
  sweepExpiredSessions();
}, 30_000);
if (typeof sweepInterval.unref === 'function') sweepInterval.unref();

export function createIngestRouter(): express.Router {
  const router = express.Router();

  // Status: live byte quota + active datasets + TTL remaining
  router.get('/status', (req: Request, res: Response) => {
    const swept = sweepExpiredSessions((req as any).correlationId);
    const now = Date.now();
    const activeDatasets = Array.from(sessions.values())
      .filter((s) => s.expiresAt > now)
      .map((s) => ({
        uploadId: s.uploadId,
        datasetId: s.datasetId,
        fileName: s.fileName,
        status: s.status,
        bytes: s.receivedBytes,
        expectedBytes: s.expectedBytes,
        chunkCount: s.chunkCount,
        rowCount: s.rowCount ?? null,
        fingerprint: s.fingerprint ?? null,
        ttlMinutes: s.ttlMinutes,
        createdAt: new Date(s.createdAt).toISOString(),
        expiresAt: new Date(s.expiresAt).toISOString(),
        remainingMs: Math.max(0, s.expiresAt - now),
      }));

    const bytesUsed = computeUsedBytes();
    res.json({
      ok: true,
      bytesUsed,
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
      quotaAvailableBytes: Math.max(0, QUOTA_TOTAL_BYTES - bytesUsed),
      usedPct: Math.min(100, (bytesUsed / QUOTA_TOTAL_BYTES) * 100),
      sweptCount: swept,
      activeDatasets,
      retainedContractsCount: sealedContractsRegistry.size,
      serverTime: new Date(now).toISOString(),
    });
  });

  // Initialize chunked/resumable upload with strict file type/name & 100 GB quota checks
  router.post('/init', (req: Request, res: Response) => {
    sweepExpiredSessions((req as any).correlationId);
    const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 200) : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.slice(0, 120) : 'application/octet-stream';
    const expectedBytes = Number(req.body?.expectedBytes ?? 0);
    const requestedTtl = Number(req.body?.ttlMinutes ?? 60);
    const ttlMinutes = ALLOWED_TTLS.has(requestedTtl) ? requestedTtl : 60;

    if (!rawFileName) {
      return res.status(400).json({ ok: false, error: 'fileName is required.' });
    }
    if (rawFileName.includes('..') || rawFileName.includes('/') || rawFileName.includes('\\')) {
      return res.status(400).json({ ok: false, code: 'INVALID_FILENAME', error: 'Invalid characters in fileName.' });
    }
    const ext = path.extname(rawFileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return res.status(415).json({
        ok: false,
        code: 'UNSUPPORTED_FILE_TYPE',
        error: 'Unsupported file extension. Allowed formats: .csv, .xlsx, .xls, .json, .ndjson.',
      });
    }
    if (!Number.isFinite(expectedBytes) || expectedBytes <= 0) {
      return res.status(400).json({ ok: false, error: 'expectedBytes must be a positive number.' });
    }

    const usedBytes = computeUsedBytes();
    if (usedBytes + expectedBytes > QUOTA_TOTAL_BYTES) {
      return res.status(413).json({
        ok: false,
        error: `Upload exceeds the 100 GB session quota (${((QUOTA_TOTAL_BYTES - usedBytes) / (1024 ** 3)).toFixed(2)} GB available). Purge or wait for TTL expiry.`,
        bytesUsed: usedBytes,
        quotaTotalBytes: QUOTA_TOTAL_BYTES,
      });
    }

    const now = Date.now();
    const uploadId = `upl_${crypto.randomBytes(8).toString('hex')}`;
    const datasetId = typeof req.body?.datasetId === 'string' && req.body.datasetId.trim()
      ? req.body.datasetId.trim().slice(0, 96)
      : `ds_${crypto.randomBytes(6).toString('hex')}`;

    const session: UploadSession = {
      uploadId,
      datasetId,
      fileName: rawFileName,
      mimeType,
      expectedBytes,
      receivedBytes: 0,
      chunkCount: 0,
      ttlMinutes,
      createdAt: now,
      expiresAt: now + ttlMinutes * 60 * 1000,
      status: 'uploading',
    };
    sessions.set(uploadId, session);

    res.status(201).json({
      ok: true,
      uploadId,
      datasetId,
      ttlMinutes,
      expiresAt: new Date(session.expiresAt).toISOString(),
      bytesUsed: computeUsedBytes(),
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
    });
  });

  // Stream / register a chunk (accepts JSON metadata or raw octet-stream body)
  router.post('/chunk', (req: Request, res: Response) => {
    sweepExpiredSessions((req as any).correlationId);
    const uploadId = String(req.headers['x-upload-id'] || req.body?.uploadId || '');
    const session = sessions.get(uploadId);
    if (!session) {
      return res.status(404).json({ ok: false, error: 'Upload session not found or expired.' });
    }

    let chunkBytes = 0;
    if (req.body && typeof req.body.byteLength === 'number') {
      chunkBytes = Math.max(0, Math.floor(req.body.byteLength));
    } else if (typeof req.body?.data === 'string') {
      chunkBytes = Buffer.byteLength(req.body.data, 'utf8');
    } else if (Buffer.isBuffer(req.body)) {
      chunkBytes = req.body.length;
    }

    // Re-check quota strictly before counting chunk
    const currentOther = computeUsedBytes() - Math.max(session.receivedBytes, session.expectedBytes);
    if (currentOther + session.receivedBytes + chunkBytes > QUOTA_TOTAL_BYTES) {
      return res.status(413).json({ ok: false, error: 'Chunk exceeds 100 GB session quota.' });
    }

    session.receivedBytes += chunkBytes;
    session.chunkCount += 1;

    res.json({
      ok: true,
      uploadId,
      receivedBytes: session.receivedBytes,
      chunkCount: session.chunkCount,
      bytesUsed: computeUsedBytes(),
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
    });
  });

  // Finalize upload
  router.post('/complete', (req: Request, res: Response) => {
    sweepExpiredSessions((req as any).correlationId);
    const uploadId = String(req.body?.uploadId || '');
    const session = sessions.get(uploadId);
    if (!session) {
      return res.status(404).json({ ok: false, error: 'Upload session not found or expired.' });
    }

    session.status = 'active';
    if (session.receivedBytes === 0) {
      session.receivedBytes = session.expectedBytes;
    }
    if (typeof req.body?.rowCount === 'number' && Number.isFinite(req.body.rowCount)) {
      session.rowCount = Math.max(0, Math.floor(req.body.rowCount));
    }
    if (typeof req.body?.fingerprint === 'string') {
      session.fingerprint = req.body.fingerprint.slice(0, 64);
    }

    res.json({
      ok: true,
      uploadId: session.uploadId,
      datasetId: session.datasetId,
      fileName: session.fileName,
      bytes: session.receivedBytes,
      bytesUsed: computeUsedBytes(),
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
      expiresAt: new Date(session.expiresAt).toISOString(),
    });
  });

  // Extend TTL for one dataset or all active sessions
  router.post('/:id/extend', (req: Request, res: Response) => {
    sweepExpiredSessions((req as any).correlationId);
    const id = req.params.id;
    const requestedTtl = Number(req.body?.ttlMinutes ?? 60);
    const addMinutes = ALLOWED_TTLS.has(requestedTtl) ? requestedTtl : 60;
    const now = Date.now();

    let updated = 0;
    for (const s of sessions.values()) {
      if (id === 'all' || s.datasetId === id || s.uploadId === id) {
        s.ttlMinutes = addMinutes;
        s.expiresAt = Math.max(s.expiresAt, now) + addMinutes * 60 * 1000;
        updated++;
      }
    }

    if (updated === 0) {
      return res.status(404).json({ ok: false, error: 'No matching active session to extend.' });
    }

    res.json({
      ok: true,
      updated,
      addedMinutes: addMinutes,
      bytesUsed: computeUsedBytes(),
      serverTime: new Date(now).toISOString(),
    });
  });

  // Retain sealed contract digest independently of TTL purge (requires approver role)
  router.post('/contracts/register', (req: Request, res: Response) => {
    const role = String(req.headers['x-user-role'] || req.body?.actorRole || '').trim().toLowerCase();
    if (role !== 'approver') {
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_ROLE',
        error: 'Approver role is required to register a sealed decision contract.',
      });
    }
    const id = typeof req.body?.id === 'string' ? req.body.id.slice(0, 64) : '';
    const sha256 = typeof req.body?.sha256 === 'string' ? req.body.sha256.slice(0, 64) : '';
    if (!id || sha256.length !== 64) {
      return res.status(400).json({ ok: false, error: 'Valid contract id and 64-char sha256 digest required.' });
    }
    sealedContractsRegistry.set(id, {
      id,
      sha256,
      datasetId: String(req.body?.datasetId || ''),
      datasetName: String(req.body?.datasetName || ''),
      sealedAt: String(req.body?.sealedAt || new Date().toISOString()),
    });
    res.json({ ok: true, id, sha256, retainedContractsCount: sealedContractsRegistry.size });
  });

  // Purge all raw datasets/sessions immediately while retaining sealed contracts
  router.post('/purge', (req: Request, res: Response) => {
    const purgedCount = sessions.size;
    sessions.clear();
    recordTtlPurge(purgedCount, false, (req as any).correlationId);
    logStructured({
      level: 'info',
      event: 'MANUAL_TTL_PURGE',
      correlationId: (req as any).correlationId,
      details: { purgedCount },
    });
    res.json({
      ok: true,
      purgedCount,
      bytesUsed: 0,
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
      retainedContractsCount: sealedContractsRegistry.size,
      purgedAt: new Date().toISOString(),
    });
  });

  // Delete a specific dataset session
  router.delete('/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    let deleted = false;
    for (const [key, s] of sessions.entries()) {
      if (key === id || s.datasetId === id) {
        sessions.delete(key);
        deleted = true;
      }
    }
    res.json({
      ok: true,
      deleted,
      bytesUsed: computeUsedBytes(),
      quotaTotalBytes: QUOTA_TOTAL_BYTES,
      retainedContractsCount: sealedContractsRegistry.size,
    });
  });

  return router;
}
