import { AuditEvent } from '../types';

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash only if Web Crypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).repeat(4);
}

export function shortHash(fullHash: string): string {
  const clean = fullHash.replace(/^sha256:/, '');
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

export async function computeEventHash(payload: {
  parentHash: string;
  projectCode: string;
  actorName: string;
  action: string;
  timestamp: string;
  details: string;
}): Promise<string> {
  const canonical = [
    payload.parentHash,
    payload.projectCode,
    payload.actorName,
    payload.action,
    payload.timestamp,
    payload.details,
  ].join('|');
  return sha256Hex(canonical);
}

export interface ChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenEventId?: string;
  expectedHash?: string;
  actualHash?: string;
}

/**
 * Audit events are stored newest-first in the UI list.
 * Verification walks oldest-first from genesis and checks both parentHash linkage and recomputed digest.
 */
export async function verifyAuditChain(eventsNewestFirst: AuditEvent[]): Promise<ChainVerificationResult> {
  if (eventsNewestFirst.length === 0) {
    return { valid: true, checkedCount: 0 };
  }
  const ordered = [...eventsNewestFirst].reverse();
  let expectedParent = 'GENESIS';

  for (const event of ordered) {
    if (event.parentHash !== expectedParent) {
      return {
        valid: false,
        checkedCount: ordered.indexOf(event),
        brokenEventId: event.id,
        expectedHash: expectedParent,
        actualHash: event.parentHash,
      };
    }
    const recomputed = await computeEventHash({
      parentHash: event.parentHash,
      projectCode: event.projectCode,
      actorName: event.actorName,
      action: event.action,
      timestamp: event.timestamp,
      details: event.details,
    });
    if (recomputed !== event.hash) {
      return {
        valid: false,
        checkedCount: ordered.indexOf(event),
        brokenEventId: event.id,
        expectedHash: recomputed,
        actualHash: event.hash,
      };
    }
    expectedParent = event.hash;
  }

  return { valid: true, checkedCount: ordered.length };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export const PROMOTIONAL_TERMS = [
  'affordable',
  'revolutionary',
  'best',
  "world's",
  'effortlessly',
  'amazing',
  'groundbreaking',
  'miracle',
  'cheapest',
  'superior',
  'unmatched',
];

export function detectPromotionalTerms(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const term of PROMOTIONAL_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      found.push(term);
    }
  }
  return found;
}

export function countReferenceNumerals(text: string): number {
  const matches = text.match(/\(\d+[a-z]?\)/gi);
  return matches ? matches.length : 0;
}

export interface DiffToken {
  type: 'equal' | 'add' | 'remove';
  value: string;
}

export function computeWordDiff(before: string, after: string): DiffToken[] {
  const a = before.trim().split(/\s+/).filter(Boolean);
  const b = after.trim().split(/\s+/).filter(Boolean);

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const result: DiffToken[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      result.push({ type: 'equal', value: a[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.push({ type: 'add', value: b[j - 1] });
      j--;
    } else {
      result.push({ type: 'remove', value: a[i - 1] });
      i--;
    }
  }

  return result.reverse();
}

export function formatIstTimestamp(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${mins} IST`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
