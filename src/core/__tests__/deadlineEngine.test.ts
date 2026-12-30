import { describe, expect, it } from 'vitest';
import {
  computeDeadlineFromRule,
  isRuleStale,
  resolveReminderBucket,
} from '../modules/moduleB/deadlineFeeEngine';
import { addCalendarOffset } from '../time';
import { DeadlineRule } from '../types';

describe('IST deadline engine, month-end handling, reminder buckets & staleness', () => {
  it('handles month-end offsets safely (non-leap and leap year)', () => {
    expect(addCalendarOffset('2026-01-31', 1, 'MONTHS')).toBe('2026-02-28');
    expect(addCalendarOffset('2024-01-31', 1, 'MONTHS')).toBe('2024-02-29');
    expect(addCalendarOffset('2026-03-31', 1, 'MONTHS')).toBe('2026-04-30');
    expect(addCalendarOffset('2024-02-29', 1, 'YEARS')).toBe('2025-02-28');
  });

  it('maps exact 30 / 14 / 3 / 0 day reminder buckets and flags >6-month stale rules', () => {
    expect(resolveReminderBucket(30)).toBe(30);
    expect(resolveReminderBucket(14)).toBe(14);
    expect(resolveReminderBucket(3)).toBe(3);
    expect(resolveReminderBucket(0)).toBe(0);
    expect(resolveReminderBucket(15)).toBeNull();

    expect(isRuleStale('2026-03-10', '2026-12-20')).toBe(true);
    expect(isRuleStale('2026-11-19', '2026-12-20')).toBe(false);
  });

  it('computes overdue flag and reminder bucket from a DeadlineRule', () => {
    const rule: DeadlineRule = {
      id: 'dl-test',
      instituteId: 'inst-1',
      createdAt: '2026-11-19T00:00:00.000Z',
      updatedAt: '2026-11-19T00:00:00.000Z',
      createdBy: 'system',
      filingType: 'COPYRIGHT',
      triggerEvent: 'DIARY_NUMBER_ISSUED',
      offsetValue: 30,
      offsetUnit: 'DAYS',
      label: '30-day objection window',
      sourceUrl: 'https://copyright.gov.in',
      lastVerifiedOn: '2026-03-01', // stale >6mo relative to Dec 2026
      verificationStatus: 'OFFICIAL_FAQ',
      notes: 'Synthetic test rule for deadline engine verification.',
    };

    const due14 = computeDeadlineFromRule(rule, '2026-12-01', '2026-12-17');
    expect(due14.dueDate).toBe('2026-12-31');
    expect(due14.daysRemaining).toBe(14);
    expect(due14.reminderBucket).toBe(14);
    expect(due14.overdue).toBe(false);
    expect(due14.stale).toBe(true);

    const overdue = computeDeadlineFromRule(rule, '2026-11-01', '2026-12-17');
    expect(overdue.overdue).toBe(true);
    expect(overdue.daysRemaining).toBeLessThan(0);
  });
});
