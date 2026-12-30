import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';
import { SEED_INSTITUTE_ID } from '../seed/seedData';

describe('SHA-256 hash-chained audit trail', () => {
  it('verifies a clean seeded chain and detects tampering of a single row', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const clean = await core.audit.verifyChain(SEED_INSTITUTE_ID);
    expect(clean.valid).toBe(true);
    expect(clean.checkedCount).toBeGreaterThanOrEqual(3);

    const rows = await core.repos.auditEvents.list();
    const target = rows[0];
    expect(target).toBeDefined();

    // Simulate out-of-band storage tampering
    const mutated = core.__inMemoryAuditTamper?.(target.id, (row) => {
      row.action = 'TAMPERED_ACTION';
    });
    expect(mutated).toBe(true);

    const broken = await core.audit.verifyChain(SEED_INSTITUTE_ID);
    expect(broken.valid).toBe(false);
    expect(broken.brokenEventId).toBe(target.id);
  });

  it('enforces insert-only semantics on audit_events', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const rows = await core.repos.auditEvents.list();
    await expect(core.repos.auditEvents.update(rows[0])).rejects.toThrow();
    await expect(core.repos.auditEvents.delete(rows[0].id)).rejects.toThrow();
  });
});
