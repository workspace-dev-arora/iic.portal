// Module B.5: Configurable Deadline & Fee Engine.
// Never hard-codes legal facts; flags rules older than 6 months as stale.

import { addCalendarOffset, diffCalendarDays, toIstCalendarDate } from '../../time';
import {
  ApplicantType,
  ComputedDeadline,
  DeadlineRule,
  FeeRule,
  IprType,
} from '../../types';

export const STALENESS_THRESHOLD_DAYS = 183; // ~6 months
export const REMINDER_BUCKETS: readonly (30 | 14 | 3 | 0)[] = [30, 14, 3, 0];

export function isRuleStale(lastVerifiedOn: string, todayIst: string): boolean {
  return diffCalendarDays(lastVerifiedOn, todayIst) > STALENESS_THRESHOLD_DAYS;
}

export function resolveReminderBucket(daysRemaining: number): 30 | 14 | 3 | 0 | null {
  if (daysRemaining === 30) return 30;
  if (daysRemaining === 14) return 14;
  if (daysRemaining === 3) return 3;
  if (daysRemaining === 0) return 0;
  return null;
}

export function computeDeadlineFromRule(
  rule: DeadlineRule,
  triggerDateIst: string,
  todayIst: string = toIstCalendarDate(new Date())
): ComputedDeadline {
  const dueDate = addCalendarOffset(triggerDateIst, rule.offsetValue, rule.offsetUnit);
  const daysRemaining = diffCalendarDays(todayIst, dueDate);
  const overdue = daysRemaining < 0;
  const stale = isRuleStale(rule.lastVerifiedOn, todayIst);

  return {
    ruleId: rule.id,
    label: rule.label,
    dueDate,
    daysRemaining,
    overdue,
    reminderBucket: resolveReminderBucket(daysRemaining),
    stale,
    verificationStatus: rule.verificationStatus,
    sourceUrl: rule.sourceUrl,
    lastVerifiedOn: rule.lastVerifiedOn,
  };
}

export function computeDeadlinesForTrigger(params: {
  rules: DeadlineRule[];
  filingType: IprType;
  triggerEvent: DeadlineRule['triggerEvent'];
  triggerDateIst: string;
  todayIst?: string;
}): ComputedDeadline[] {
  const today = params.todayIst ?? toIstCalendarDate(new Date());
  return params.rules
    .filter((r) => r.filingType === params.filingType && r.triggerEvent === params.triggerEvent)
    .map((r) => computeDeadlineFromRule(r, params.triggerDateIst, today))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function suggestFeeSchedule(params: {
  feeRules: FeeRule[];
  filingType: IprType;
  applicantType: ApplicantType;
  todayIst?: string;
}): Array<FeeRule & { stale: boolean }> {
  const today = params.todayIst ?? toIstCalendarDate(new Date());
  const tier =
    params.filingType === 'COPYRIGHT'
      ? 'NATURAL_PERSON_OR_EDU'
      : params.applicantType === 'STUDENT' ||
        params.applicantType === 'INSTITUTE' ||
        params.applicantType === 'JOINT'
      ? 'NATURAL_PERSON_OR_EDU'
      : 'OTHER';

  return params.feeRules
    .filter(
      (r) =>
        r.filingType === params.filingType &&
        (r.applicantTier === tier || r.applicantTier === 'NO_FEE' || r.applicantTier === 'GOODS_ARTISTIC')
    )
    .map((r) => ({
      ...r,
      stale: isRuleStale(r.lastVerifiedOn, today),
    }));
}
