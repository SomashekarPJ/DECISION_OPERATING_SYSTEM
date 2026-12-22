import type {
  ApprovedDecisionContract,
  CanonicalDecisionContractPayload,
} from '../types/decisionPipeline.ts';

/**
 * Deterministic canonical JSON serialization with sorted keys
 * so the SHA-256 contract digest is reproducible across platforms.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJsonStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  return `{${sortedKeys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`).join(',')}}`;
}

/**
 * Real SHA-256 digest via Web Crypto API (crypto.subtle.digest).
 */
export async function computeSha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sealDecisionContract(
  payload: CanonicalDecisionContractPayload
): Promise<ApprovedDecisionContract> {
  const canonical = canonicalJsonStringify(payload);
  const sha256 = await computeSha256Hex(canonical);
  return {
    id: `CTR-${Date.now().toString(36).toUpperCase()}-${sha256.slice(0, 6).toUpperCase()}`,
    sha256,
    payload,
  };
}

/**
 * Fast synchronous FNV-1a 64-bit-style hex fingerprint for compact dataset identity.
 */
export function computeDatasetFingerprint(
  name: string,
  rowCount: number,
  colSignatures: string[]
): string {
  const seed = `${name}|${rowCount}|${colSignatures.join(';')}`;
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}
