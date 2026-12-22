import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { canonicalJsonStringify } from '../src/services/contractCrypto.ts';
import { logStructured, recordDigestMismatch } from './observability.ts';

export type GovernanceAction = 'approve' | 'revise' | 'reject';
export type ActorRole = 'analyst' | 'approver';

export interface AuditLedgerEntry {
  seq: number;
  action: GovernanceAction;
  contractId: string;
  sha256: string;
  actorRole: ActorRole;
  actorName: string;
  note: string;
  datasetId: string;
  datasetName: string;
  calculationVersion: string;
  selectedAlternative: string;
  prevEntryHash: string;
  entryHash: string;
  recordedAt: string;
  payload: Record<string, unknown>;
}

const auditLedger: AuditLedgerEntry[] = [];

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function resolveActorRole(req: Request): ActorRole | null {
  const raw = String(req.headers['x-user-role'] || req.body?.actorRole || '')
    .trim()
    .toLowerCase();
  if (raw === 'analyst') return 'analyst';
  if (raw === 'approver') return 'approver';
  return null;
}

export function appendGovernanceEntry(args: {
  action: GovernanceAction;
  actorRole: ActorRole;
  actorName: string;
  note?: string;
  contractId?: string;
  clientSha256?: string;
  payload: Record<string, unknown>;
  correlationId?: string;
}): { ok: true; entry: AuditLedgerEntry } | { ok: false; status: number; code: string; error: string } {
  if (args.actorRole !== 'approver') {
    logStructured({
      level: 'warn',
      event: 'UNAUTHORIZED_GOVERNANCE_ATTEMPT',
      correlationId: args.correlationId,
      details: { actorRole: args.actorRole, action: args.action },
    });
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ROLE',
      error: 'Approver role is required to approve, revise, or reject a decision contract.',
    };
  }

  const canonical = canonicalJsonStringify(args.payload);
  const computedSha256 = sha256Hex(canonical);

  if (args.clientSha256 && args.clientSha256.toLowerCase() !== computedSha256.toLowerCase()) {
    recordDigestMismatch(args.contractId || 'unknown', args.correlationId);
    return {
      ok: false,
      status: 400,
      code: 'DIGEST_MISMATCH',
      error: 'Submitted SHA-256 digest does not match canonical payload digest.',
    };
  }

  const seq = auditLedger.length + 1;
  const contractId =
    args.contractId && args.contractId.trim()
      ? args.contractId.trim().slice(0, 64)
      : `CTR-${seq.toString().padStart(4, '0')}-${computedSha256.slice(0, 6).toUpperCase()}`;
  const prevEntryHash =
    auditLedger.length > 0 ? auditLedger[auditLedger.length - 1].entryHash : '0'.repeat(64);
  const recordedAt = new Date().toISOString();
  const entryHash = sha256Hex(
    `${seq}|${args.action}|${contractId}|${computedSha256}|${prevEntryHash}|${recordedAt}`
  );

  const entry: AuditLedgerEntry = {
    seq,
    action: args.action,
    contractId,
    sha256: computedSha256,
    actorRole: args.actorRole,
    actorName: args.actorName.slice(0, 80) || 'Approver',
    note: (args.note || '').slice(0, 280),
    datasetId: String(args.payload.datasetId || ''),
    datasetName: String(args.payload.datasetName || ''),
    calculationVersion: String(args.payload.calculationVersion || 'v1'),
    selectedAlternative: String(args.payload.selectedAlternative || ''),
    prevEntryHash,
    entryHash,
    recordedAt,
    payload: args.payload,
  };

  // Append-only ledger push (entries are never mutated or deleted)
  auditLedger.push(Object.freeze(entry));

  logStructured({
    level: 'info',
    event: 'GOVERNANCE_CONTRACT_RECORDED',
    correlationId: args.correlationId,
    details: { contractId, action: args.action, seq, sha256: computedSha256 },
  });

  return { ok: true, entry };
}

export function verifyContractDigest(
  payload: Record<string, unknown>,
  expectedSha256: string,
  correlationId?: string,
  contractId?: string
): { valid: boolean; computedSha256: string; expectedSha256: string } {
  const canonical = canonicalJsonStringify(payload);
  const computedSha256 = sha256Hex(canonical);
  const valid = computedSha256.toLowerCase() === expectedSha256.trim().toLowerCase();
  if (!valid) {
    recordDigestMismatch(contractId || 'verify_check', correlationId);
  }
  return { valid, computedSha256, expectedSha256: expectedSha256.trim().toLowerCase() };
}

export function getAuditLedgerEntries(): readonly AuditLedgerEntry[] {
  return auditLedger;
}

export function resetGovernanceLedgerForTests() {
  auditLedger.length = 0;
}

export function createGovernanceRouter(): express.Router {
  const router = express.Router();

  // Query append-only audit ledger
  router.get('/', (req: Request, res: Response) => {
    const datasetId = typeof req.query?.datasetId === 'string' ? req.query.datasetId : null;
    const entries = datasetId
      ? auditLedger.filter((e) => e.datasetId === datasetId)
      : auditLedger;
    res.json({
      ok: true,
      total: entries.length,
      entries: [...entries].reverse(),
    });
  });

  // Human Approval / Revise / Reject with strict RBAC (approver only) + SHA-256 verification
  router.post('/approve', (req: Request, res: Response) => {
    const role = resolveActorRole(req);
    const correlationId = (req as any).correlationId as string | undefined;
    if (!role) {
      return res.status(403).json({
        ok: false,
        code: 'MISSING_ACTOR_ROLE',
        error: 'Explicit role header (x-user-role: approver) is required.',
      });
    }

    const actionRaw = String(req.body?.action || 'approve').toLowerCase();
    const action: GovernanceAction =
      actionRaw === 'revise' || actionRaw === 'reject' ? actionRaw : 'approve';
    const payload = req.body?.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ ok: false, error: 'Canonical decision contract payload object is required.' });
    }

    const actorName = String(req.headers['x-actor-name'] || payload.approverName || 'Approver');
    const result = appendGovernanceEntry({
      action,
      actorRole: role,
      actorName,
      note: typeof req.body?.note === 'string' ? req.body.note : String(payload.approverNote || ''),
      contractId: typeof req.body?.id === 'string' ? req.body.id : undefined,
      clientSha256: typeof req.body?.sha256 === 'string' ? req.body.sha256 : undefined,
      payload,
      correlationId,
    });

    if ('error' in result) {
      return res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
    }

    return res.status(201).json({
      ok: true,
      contract: {
        id: result.entry.contractId,
        sha256: result.entry.sha256,
        action: result.entry.action,
        seq: result.entry.seq,
        entryHash: result.entry.entryHash,
        recordedAt: result.entry.recordedAt,
        payload: result.entry.payload,
      },
    });
  });

  // Verify contract integrity against canonical SHA-256 digest & ledger chain
  router.post('/verify', (req: Request, res: Response) => {
    const correlationId = (req as any).correlationId as string | undefined;
    const payload = req.body?.payload;
    const sha256 = typeof req.body?.sha256 === 'string' ? req.body.sha256 : '';
    const id = typeof req.body?.id === 'string' ? req.body.id : undefined;

    if (!payload || typeof payload !== 'object' || sha256.trim().length !== 64) {
      return res.status(400).json({
        ok: false,
        error: 'Contract payload object and 64-character sha256 digest are required.',
      });
    }

    const check = verifyContractDigest(payload, sha256, correlationId, id);
    const ledgerMatch = auditLedger.find((e) => e.sha256 === check.computedSha256) ?? null;

    if (!check.valid) {
      return res.status(422).json({
        ok: false,
        valid: false,
        code: 'DIGEST_MISMATCH',
        computedSha256: check.computedSha256,
        expectedSha256: check.expectedSha256,
        error: 'Contract integrity check failed: canonical SHA-256 digest does not match.',
      });
    }

    return res.json({
      ok: true,
      valid: true,
      computedSha256: check.computedSha256,
      recordedInLedger: Boolean(ledgerMatch),
      ledgerSeq: ledgerMatch?.seq ?? null,
      action: ledgerMatch?.action ?? null,
    });
  });

  return router;
}
