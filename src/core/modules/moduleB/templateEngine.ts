// Module B.3: Data-driven template engine.
// Formats are versioned JSON records; published versions are immutable.

import { generateUuid } from '../../crypto';
import { AppError } from '../../errors';
import { RepositoryBundle } from '../../repositories/interfaces';
import { nowUtcIso, toIstCalendarDate } from '../../time';
import { IprStage, IprType, SessionActor, TemplateSection, TemplateVersion } from '../../types';

const BOUNDARY_STAGES: ReadonlySet<IprStage> = new Set([
  'DRAFT_IDEA',
  'IDEA_APPROVED',
  'DRAFT1_ACCEPTED',
]);

export class TemplateEngine {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async listTemplates(filingType?: IprType): Promise<TemplateVersion[]> {
    const all = await this.repos.templateVersions.list();
    return all
      .filter((t) => !filingType || t.filingType === filingType)
      .sort((a, b) => a.filingType.localeCompare(b.filingType) || a.stage - b.stage || b.version - a.version);
  }

  async getLatestPublished(filingType: IprType, stage: 1 | 2): Promise<TemplateVersion | null> {
    const all = await this.listTemplates(filingType);
    const matching = all
      .filter((t) => t.stage === stage && t.published)
      .sort((a, b) => b.version - a.version);
    return matching[0] ?? null;
  }

  async checkForNewerVersion(pinnedTemplateId: string): Promise<{
    newerAvailable: boolean;
    current: TemplateVersion | null;
    latest: TemplateVersion | null;
  }> {
    const current = await this.repos.templateVersions.getById(pinnedTemplateId);
    if (!current) return { newerAvailable: false, current: null, latest: null };
    const latest = await this.getLatestPublished(current.filingType, current.stage);
    const newerAvailable = Boolean(latest && latest.version > current.version);
    return { newerAvailable, current, latest };
  }

  canMigrateAtStage(stage: IprStage): boolean {
    return BOUNDARY_STAGES.has(stage);
  }

  async createDraftTemplateVersion(params: {
    actor: SessionActor;
    templateKey: string;
    filingType: IprType;
    stage: 1 | 2;
    title: string;
    notice?: string;
    sections: TemplateSection[];
  }): Promise<TemplateVersion> {
    const isCoord = params.actor.roleAssignments.some(
      (r) => r.role === 'IPR_COORDINATOR' || r.role === 'SUPER_ADMIN'
    );
    if (!isCoord) {
      throw new AppError('FORBIDDEN', 'Only the IPR Coordinator can manage templates.');
    }

    const existing = (await this.repos.templateVersions.list()).filter(
      (t) => t.templateKey === params.templateKey
    );
    const nextVersion = existing.length > 0 ? Math.max(...existing.map((t) => t.version)) + 1 : 1;
    const at = nowUtcIso(this.clock);
    const tpl: TemplateVersion = {
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      templateKey: params.templateKey,
      filingType: params.filingType,
      stage: params.stage,
      version: nextVersion,
      title: params.title.trim(),
      notice: params.notice ?? 'Starter format, replace with college formats.',
      sections: params.sections,
      effectiveFrom: toIstCalendarDate(at),
      effectiveTo: null,
      published: false,
      publishedAt: null,
    };
    return this.repos.templateVersions.insert(tpl);
  }

  async updateUnpublishedTemplate(params: {
    actor: SessionActor;
    templateId: string;
    title?: string;
    sections?: TemplateSection[];
  }): Promise<TemplateVersion> {
    const existing = await this.repos.templateVersions.getById(params.templateId);
    if (!existing) throw new AppError('NOT_FOUND', 'Template version not found.');
    if (existing.published) {
      throw new AppError(
        'IMMUTABLE_RECORD',
        'Published template versions are immutable. Create a new version instead.'
      );
    }
    const isCoord = params.actor.roleAssignments.some(
      (r) => r.role === 'IPR_COORDINATOR' || r.role === 'SUPER_ADMIN'
    );
    if (!isCoord) {
      throw new AppError('FORBIDDEN', 'Only the IPR Coordinator can edit templates.');
    }
    return this.repos.templateVersions.update({
      ...existing,
      title: params.title?.trim() ?? existing.title,
      sections: params.sections ?? existing.sections,
      updatedAt: nowUtcIso(this.clock),
    });
  }

  async publishTemplateVersion(actor: SessionActor, templateId: string): Promise<TemplateVersion> {
    const existing = await this.repos.templateVersions.getById(templateId);
    if (!existing) throw new AppError('NOT_FOUND', 'Template version not found.');
    const isCoord = actor.roleAssignments.some(
      (r) => r.role === 'IPR_COORDINATOR' || r.role === 'SUPER_ADMIN'
    );
    if (!isCoord) {
      throw new AppError('FORBIDDEN', 'Only the IPR Coordinator can publish templates.');
    }
    if (existing.published) return existing;
    const at = nowUtcIso(this.clock);

    // Close previous active published version's effectiveTo date.
    const peers = (await this.repos.templateVersions.list()).filter(
      (t) => t.templateKey === existing.templateKey && t.published && t.effectiveTo === null
    );
    for (const p of peers) {
      await this.repos.templateVersions.update({
        ...p,
        effectiveTo: toIstCalendarDate(at),
        updatedAt: at,
      });
    }

    return this.repos.templateVersions.update({
      ...existing,
      published: true,
      publishedAt: at,
      effectiveFrom: toIstCalendarDate(at),
      updatedAt: at,
    });
  }
}
