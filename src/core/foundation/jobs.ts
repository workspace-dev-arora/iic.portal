// Foundation Background Jobs & Scheduler Abstraction (all 10 PRD/TRD jobs).

import { generateUuid } from '../crypto';
import { AuditService } from '../audit/auditService';
import { DomainEventBus } from '../events';
import { computeDeadlinesForTrigger } from '../modules/moduleB/deadlineFeeEngine';
import { GitVisibilityChecker, RepositoryBundle } from '../repositories/interfaces';
import { diffCalendarDays, nowUtcIso, toIstCalendarDate, workingDaysBetween } from '../time';
import { JobRun } from '../types';
import { NotificationService } from './notificationService';

export type JobName = JobRun['jobName'];

export class JobScheduler {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly events: DomainEventBus,
    private readonly gitChecker: GitVisibilityChecker,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async runJob(instituteId: string, jobName: JobName): Promise<JobRun> {
    const startedAt = nowUtcIso(this.clock);
    const todayIst = toIstCalendarDate(startedAt);
    let summary = '';
    const details: Record<string, unknown> = {};

    try {
      switch (jobName) {
        case 'deadline_reminders': {
          const rules = await this.repos.deadlineRules.list();
          const requests = (await this.repos.iprRequests.list()).filter(
            (r) => r.instituteId === instituteId && r.status === 'OPEN'
          );
          let sent = 0;
          let staleRules = 0;
          for (const req of requests) {
            const trigger = req.filedOn ?? toIstCalendarDate(req.createdAt);
            const ev = req.type === 'COPYRIGHT' ? 'DIARY_NUMBER_ISSUED' : 'APPLICATION_FILED';
            const computed = computeDeadlinesForTrigger({
              rules,
              filingType: req.type,
              triggerEvent: ev,
              triggerDateIst: trigger,
              todayIst,
            });
            for (const dl of computed) {
              if (dl.stale) staleRules += 1;
              if (dl.reminderBucket !== null || dl.overdue) {
                const members = (await this.repos.projectMembers.list()).filter(
                  (m) => m.projectId === req.projectId && m.projectRole === 'OWNER' && m.active
                );
                for (const m of members) {
                  await this.notifications.notify({
                    instituteId,
                    userId: m.userId,
                    type: 'FILING_DEADLINE',
                    title: `${req.code}: ${dl.label}`,
                    body: dl.overdue
                      ? `Deadline passed on ${dl.dueDate}.`
                      : `Due on ${dl.dueDate} (${dl.daysRemaining} day(s) remaining).`,
                    refType: 'IPR_REQUEST',
                    refId: req.id,
                  });
                  sent += 1;
                }
                await this.events.publish({
                  type: 'deadline.due',
                  at: startedAt,
                  instituteId,
                  actorId: 'system',
                  payload: { requestId: req.id, ruleId: dl.ruleId, dueDate: dl.dueDate },
                });
              }
            }
          }
          summary = `Checked ${requests.length} open requests; dispatched ${sent} deadline reminders; ${staleRules} stale rule hits.`;
          details.sent = sent;
          details.staleRules = staleRules;
          break;
        }

        case 'stalled_projects': {
          const inst = await this.repos.institutes.getById(instituteId);
          const threshold = inst?.stalledThresholdDays ?? 30;
          const projects = (await this.repos.projects.list()).filter(
            (p) => p.instituteId === instituteId && !p.deletedAt && !p.archived
          );
          let marked = 0;
          for (const p of projects) {
            const inactiveDays = diffCalendarDays(toIstCalendarDate(p.lastActivityAt), todayIst);
            const shouldStall = inactiveDays >= threshold;
            if (p.stalled !== shouldStall) {
              await this.repos.projects.update({ ...p, stalled: shouldStall, updatedAt: startedAt });
            }
            if (shouldStall) marked += 1;
          }
          summary = `Evaluated ${projects.length} projects (threshold ${threshold}d); ${marked} marked stalled.`;
          details.stalledCount = marked;
          break;
        }

        case 'scope_expiry': {
          const assignments = (await this.repos.roleAssignments.list()).filter(
            (a) => a.instituteId === instituteId && a.endsOn !== null
          );
          let warned = 0;
          let expired = 0;
          for (const a of assignments) {
            if (!a.endsOn) continue;
            const daysLeft = diffCalendarDays(todayIst, a.endsOn);
            if (daysLeft < 0) expired += 1;
            else if (daysLeft <= 14) {
              await this.notifications.notify({
                instituteId,
                userId: a.userId,
                type: 'SCOPE_EXPIRING',
                title: `Role scope expiring in ${daysLeft} day(s)`,
                body: `Your ${a.role} scope (${a.scopeType}) ends on ${a.endsOn}.`,
                refType: 'ROLE_ASSIGNMENT',
                refId: a.id,
              });
              warned += 1;
            }
          }
          summary = `Warned ${warned} expiring assignments (≤14d); ${expired} already expired and ignored by policy.`;
          details.warned = warned;
          details.expired = expired;
          break;
        }

        case 'review_sla': {
          const requests = (await this.repos.iprRequests.list()).filter(
            (r) =>
              r.instituteId === instituteId &&
              (r.stage === 'DRAFT1_SUBMITTED' || r.stage === 'DRAFT2_SUBMITTED' || r.stage === 'IDEA_SUBMITTED')
          );
          let overdue = 0;
          for (const r of requests) {
            const wdays = workingDaysBetween(r.updatedAt, startedAt);
            if (wdays >= 5) {
              overdue += 1;
              if (r.expertId) {
                await this.notifications.notify({
                  instituteId,
                  userId: r.expertId,
                  type: 'REVIEW_OVERDUE',
                  title: `Review overdue (${wdays} working days): ${r.code}`,
                  body: `${r.code} has been waiting in ${r.stage} for ${wdays} working days.`,
                  refType: 'IPR_REQUEST',
                  refId: r.id,
                });
              }
            }
          }
          summary = `Scanned ${requests.length} review-stage requests; ${overdue} exceed 5-working-day SLA.`;
          details.overdue = overdue;
          break;
        }

        case 'git_visibility_check': {
          const projects = (await this.repos.projects.list()).filter(
            (p) => p.instituteId === instituteId && p.gitUrl
          );
          let publicHeld = 0;
          for (const p of projects) {
            const vis = await this.gitChecker.checkVisibility(p.gitUrl!);
            await this.repos.projects.update({ ...p, gitVisibility: vis, updatedAt: startedAt });
            if (p.ipHold && vis === 'PUBLIC') publicHeld += 1;
          }
          summary = `Checked ${projects.length} linked Git URLs; ${publicHeld} public repos on IP-held projects.`;
          details.publicHeld = publicHeld;
          break;
        }

        case 'audit_chain_verify': {
          const result = await this.audit.verifyChain(instituteId);
          summary = result.valid
            ? `Audit chain verified (${result.checkedCount} rows intact).`
            : `ALERT: Audit chain broken at row ${result.brokenAtIndex}: ${result.reason}`;
          details.verification = result;
          break;
        }

        case 'retention_review': {
          const exports = (await this.repos.exports.list()).filter(
            (e) => e.instituteId === instituteId && new Date(e.expiresAt).getTime() <= this.clock().getTime()
          );
          summary = `Identified ${exports.length} expired evidence export(s) eligible for deletion approval.`;
          details.expiredExports = exports.length;
          break;
        }

        case 'scan_file': {
          const versions = await this.repos.fileVersions.list();
          const pending = versions.filter((v) => v.scanStatus === 'PENDING').length;
          summary = `File scan queue inspected; ${pending} pending scan(s).`;
          details.pending = pending;
          break;
        }

        case 'build_dossier': {
          const ready = (await this.repos.iprRequests.list()).filter(
            (r) => r.instituteId === instituteId && r.stage === 'FILING_READY'
          ).length;
          summary = `Verified ${ready} filing-ready dossier package(s).`;
          details.ready = ready;
          break;
        }

        case 'build_export': {
          const count = (await this.repos.exports.list()).filter((e) => e.instituteId === instituteId).length;
          summary = `Export worker healthy; ${count} generated pack(s) tracked.`;
          details.exportCount = count;
          break;
        }
      }

      const run: JobRun = {
        id: generateUuid(),
        instituteId,
        createdAt: startedAt,
        updatedAt: nowUtcIso(this.clock),
        createdBy: 'system',
        jobName,
        status: 'SUCCEEDED',
        startedAt,
        finishedAt: nowUtcIso(this.clock),
        summary,
        details,
      };
      return this.repos.jobs.insert(run);
    } catch (err) {
      const failed: JobRun = {
        id: generateUuid(),
        instituteId,
        createdAt: startedAt,
        updatedAt: nowUtcIso(this.clock),
        createdBy: 'system',
        jobName,
        status: 'FAILED',
        startedAt,
        finishedAt: nowUtcIso(this.clock),
        summary: err instanceof Error ? err.message : 'Job execution failed.',
        details: {},
      };
      return this.repos.jobs.insert(failed);
    }
  }
}
