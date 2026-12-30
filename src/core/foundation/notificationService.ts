import { generateUuid } from '../crypto';
import { EmailProvider, RepositoryBundle } from '../repositories/interfaces';
import { NotificationRecord } from '../types';
import { nowUtcIso } from '../time';

const MANDATORY_TYPES: ReadonlySet<NotificationRecord['type']> = new Set([
  'IPR_STAGE_CHANGED',
  'FILING_DEADLINE',
  'SECURITY_BREAK_GLASS',
  'FILE_QUARANTINED',
]);

export class NotificationService {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly emailProvider: EmailProvider,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async notify(params: {
    instituteId: string;
    userId: string;
    type: NotificationRecord['type'];
    title: string;
    body: string; // Never pass draft content in email/notification bodies.
    refType?: string;
    refId?: string;
    createdBy?: string;
  }): Promise<NotificationRecord> {
    const at = nowUtcIso(this.clock);
    const mandatory = MANDATORY_TYPES.has(params.type);
    const user = await this.repos.users.getById(params.userId);
    const prefs = (await this.repos.notificationPreferences.list()).find(
      (p) => p.userId === params.userId
    );

    let shouldEmail = mandatory;
    if (!mandatory && prefs) {
      if (params.type === 'COMMENT_MENTION') shouldEmail = prefs.emailComments;
      else if (params.type === 'SCOPE_EXPIRING') shouldEmail = prefs.emailScopeWarnings;
      else shouldEmail = prefs.emailWeeklyDigest;
    } else if (!mandatory) {
      shouldEmail = true;
    }

    // Email bodies are plain reminders with zero draft content.
    let emailQueued = false;
    if (shouldEmail && user && user.status === 'ACTIVE' && !user.deletedAt) {
      await this.emailProvider.send({
        to: user.email,
        subject: `[IIC Launchpad] ${params.title}`,
        bodyText: `${params.body}\n\nOpen the portal to view details securely. No draft content is included in emails.`,
      });
      emailQueued = true;
    }

    const record: NotificationRecord = {
      id: generateUuid(),
      instituteId: params.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.createdBy ?? 'system',
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      mandatory,
      read: false,
      emailQueued,
      refType: params.refType,
      refId: params.refId,
    };

    return this.repos.notifications.insert(record);
  }

  async listForUser(userId: string): Promise<NotificationRecord[]> {
    return (await this.repos.notifications.list())
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationRecord | null> {
    const existing = await this.repos.notifications.getById(notificationId);
    if (!existing || existing.userId !== userId) return null;
    return this.repos.notifications.update({
      ...existing,
      read: true,
      updatedAt: nowUtcIso(this.clock),
    });
  }
}
