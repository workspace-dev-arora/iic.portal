import { canonicalJson, generateUuid, sha256String } from '../crypto';
import { AppError } from '../errors';
import { AuditEventRepository } from '../repositories/interfaces';
import { allow } from '../policy/policy';
import { AuditEvent, Role, SessionActor } from '../types';
import { nowUtcIso } from '../time';

export const AUDIT_MAX_EXPORT_ROWS = 50_000;
export const GENESIS_HASH = 'GENESIS_00000000000000000000000000000000000000000000000000000000';

export interface AuditChainVerification {
  valid: boolean;
  checkedCount: number;
  brokenAtIndex: number | null;
  brokenEventId: string | null;
  reason: string | null;
}

export interface AuditSearchFilter {
  actorId?: string;
  action?: string;
  recordType?: string;
  recordId?: string;
  fromIso?: string;
  toIso?: string;
}

export async function computeAuditEventHash(
  row: Omit<AuditEvent, 'hash'>
): Promise<string> {
  const material = canonicalJson({
    id: row.id,
    instituteId: row.instituteId,
    actorId: row.actorId,
    actorName: row.actorName,
    actorRole: row.actorRole,
    action: row.action,
    recordType: row.recordType,
    recordId: row.recordId,
    at: row.at,
    ip: row.ip,
    before: row.before,
    after: row.after,
    prevHash: row.prevHash,
  });
  return sha256String(material);
}

export class AuditService {
  constructor(
    private readonly repo: AuditEventRepository,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async record(params: {
    instituteId: string;
    actorId: string;
    actorName: string;
    actorRole: Role | 'SYSTEM';
    action: string;
    recordType: string;
    recordId: string;
    ip: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  }): Promise<AuditEvent> {
    const latest = await this.repo.getLatest(params.instituteId);
    const prevHash = latest?.hash ?? GENESIS_HASH;
    const at = nowUtcIso(this.clock);
    const draft: Omit<AuditEvent, 'hash'> = {
      id: generateUuid(),
      instituteId: params.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actorId,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: params.action,
      recordType: params.recordType,
      recordId: params.recordId,
      at,
      ip: params.ip || '0.0.0.0',
      before: params.before ?? null,
      after: params.after ?? null,
      prevHash,
    };
    const hash = await computeAuditEventHash(draft);
    return this.repo.insert({ ...draft, hash });
  }

  async verifyChain(instituteId: string): Promise<AuditChainVerification> {
    const rows = await this.repo.listByInstitute(instituteId);
    let expectedPrev = GENESIS_HASH;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.prevHash !== expectedPrev) {
        return {
          valid: false,
          checkedCount: i + 1,
          brokenAtIndex: i,
          brokenEventId: row.id,
          reason: `prevHash mismatch at row ${i} (${row.action}). Expected ${expectedPrev.slice(0, 12)}..., found ${row.prevHash.slice(0, 12)}...`,
        };
      }
      // Anonymised rows resulting from DPDP erasure keep a marker; non-anonymised rows must match exact hash.
      if (!row.anonymised) {
        const { hash, ...rest } = row;
        const recomputed = await computeAuditEventHash(rest);
        if (recomputed !== hash) {
          return {
            valid: false,
            checkedCount: i + 1,
            brokenAtIndex: i,
            brokenEventId: row.id,
            reason: `SHA-256 content digest mismatch at row ${i} (${row.action}).`,
          };
        }
      }
      expectedPrev = row.hash;
    }

    return {
      valid: true,
      checkedCount: rows.length,
      brokenAtIndex: null,
      brokenEventId: null,
      reason: null,
    };
  }

  async search(
    actor: SessionActor,
    filter: AuditSearchFilter = {},
    options?: { limit?: number; offset?: number }
  ): Promise<{ items: AuditEvent[]; total: number; truncated: boolean }> {
    const decision = allow(actor, 'audit.view', {
      instituteId: actor.user.instituteId,
      resourceType: 'AUDIT',
    });
    if (!decision.allowed) {
      throw new AppError('FORBIDDEN', decision.reason);
    }

    const all = await this.repo.listByInstitute(actor.user.instituteId);
    const filtered = all.filter((ev) => {
      if (decision.level === 'OWN_ACTIONS' && ev.actorId !== actor.user.id) return false;
      if (
        decision.level === 'ALL_IPR' &&
        !ev.recordType.toUpperCase().includes('IPR') &&
        !ev.action.toLowerCase().includes('ipr') &&
        !ev.action.toLowerCase().includes('ip hold') &&
        !ev.action.toLowerCase().includes('grant')
      ) {
        return false;
      }
      if (decision.level === 'SCOPED') {
        const afterDept = typeof ev.after?.departmentId === 'string' ? ev.after.departmentId : undefined;
        const afterProj = typeof ev.after?.projectId === 'string' ? ev.after.projectId : undefined;
        const sc = allow(actor, 'audit.view', {
          instituteId: ev.instituteId,
          departmentId: afterDept,
          projectId: afterProj,
          resourceType: 'AUDIT',
        });
        if (!sc.allowed) return false;
      }

      if (filter.actorId && ev.actorId !== filter.actorId) return false;
      if (filter.action && !ev.action.toLowerCase().includes(filter.action.toLowerCase())) return false;
      if (filter.recordType && ev.recordType !== filter.recordType) return false;
      if (filter.recordId && ev.recordId !== filter.recordId) return false;
      if (filter.fromIso && ev.at < filter.fromIso) return false;
      if (filter.toIso && ev.at > filter.toIso) return false;
      return true;
    });

    const newestFirst = [...filtered].reverse();
    const limit = Math.min(options?.limit ?? 100, AUDIT_MAX_EXPORT_ROWS);
    const offset = Math.max(0, options?.offset ?? 0);
    return {
      items: newestFirst.slice(offset, offset + limit),
      total: newestFirst.length,
      truncated: newestFirst.length > limit,
    };
  }

  async exportCsv(actor: SessionActor, filter: AuditSearchFilter = {}): Promise<{ csv: string; rowCount: number }> {
    const result = await this.search(actor, filter, { limit: AUDIT_MAX_EXPORT_ROWS, offset: 0 });
    const header = 'id,at,actorId,actorName,actorRole,action,recordType,recordId,ip,prevHash,hash';
    const lines = result.items.map((e) =>
      [
        e.id,
        e.at,
        e.actorId,
        JSON.stringify(e.actorName),
        e.actorRole,
        JSON.stringify(e.action),
        e.recordType,
        e.recordId,
        e.ip,
        e.prevHash,
        e.hash,
      ].join(',')
    );
    await this.record({
      instituteId: actor.user.instituteId,
      actorId: actor.user.id,
      actorName: actor.user.name,
      actorRole: actor.roleAssignments[0]?.role ?? 'STUDENT_OWNER',
      action: 'EXPORTED_AUDIT_CSV',
      recordType: 'AUDIT',
      recordId: 'export',
      ip: actor.ip,
      after: { rowCount: result.items.length, filter },
    });
    return { csv: [header, ...lines].join('\n'), rowCount: result.items.length };
  }
}
