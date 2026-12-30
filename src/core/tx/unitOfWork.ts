// Logical transaction coordinator enforcing idempotency keys, rollback on failure,
// and atomic audit event recording alongside state mutations.

import { AuditService } from '../audit/auditService';
import { RepositoryBundle } from '../repositories/interfaces';
import { Role, SessionActor } from '../types';
import { nowUtcIso } from '../time';

export interface TxAuditSpec {
  action: string;
  recordType: string;
  recordId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  roleOverride?: Role | 'SYSTEM';
}

export class UnitOfWork {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly audit: AuditService,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async run<T>(params: {
    actor: SessionActor;
    actionName: string;
    idempotencyKey?: string;
    execute: () => Promise<{ result: T; audit: TxAuditSpec }>;
  }): Promise<{ result: T; replayed: boolean }> {
    const key = params.idempotencyKey?.trim();
    if (key) {
      const compositeKey = `${params.actor.user.instituteId}:${params.actor.user.id}:${params.actionName}:${key}`;
      const existing = await this.repos.idempotency.get(compositeKey);
      if (existing) {
        return { result: JSON.parse(existing.resultJson) as T, replayed: true };
      }
      const snap = this.repos.snapshot();
      try {
        const { result, audit } = await params.execute();
        await this.audit.record({
          instituteId: params.actor.user.instituteId,
          actorId: params.actor.user.id,
          actorName: params.actor.user.name,
          actorRole: audit.roleOverride ?? params.actor.roleAssignments[0]?.role ?? 'STUDENT_OWNER',
          action: audit.action,
          recordType: audit.recordType,
          recordId: audit.recordId,
          ip: params.actor.ip,
          before: audit.before ?? null,
          after: audit.after ?? null,
        });
        await this.repos.idempotency.set({
          key: compositeKey,
          actorId: params.actor.user.id,
          action: params.actionName,
          resultJson: JSON.stringify(result),
          createdAt: nowUtcIso(this.clock),
        });
        return { result, replayed: false };
      } catch (err) {
        if (snap) this.repos.restore(snap);
        throw err;
      }
    }

    const snap = this.repos.snapshot();
    try {
      const { result, audit } = await params.execute();
      await this.audit.record({
        instituteId: params.actor.user.instituteId,
        actorId: params.actor.user.id,
        actorName: params.actor.user.name,
        actorRole: audit.roleOverride ?? params.actor.roleAssignments[0]?.role ?? 'STUDENT_OWNER',
        action: audit.action,
        recordType: audit.recordType,
        recordId: audit.recordId,
        ip: params.actor.ip,
        before: audit.before ?? null,
        after: audit.after ?? null,
      });
      return { result, replayed: false };
    } catch (err) {
      if (snap) this.repos.restore(snap);
      throw err;
    }
  }
}
