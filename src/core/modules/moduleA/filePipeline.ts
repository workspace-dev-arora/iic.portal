// Module A File Pipeline (A3 & A14):
// 100 MB cap, MIME allow-list, magic-byte inspection blocking executables,
// SHA-256 verification, ClamAV mock scanning with quarantine, immutable versions, restore as new version,
// and short-lived signed download URLs with watermark metadata for held drafts.

import { generateUuid, sha256Bytes } from '../../crypto';
import { AppError } from '../../errors';
import { DomainEventBus } from '../../events';
import { NotificationService } from '../../foundation/notificationService';
import { allow } from '../../policy/policy';
import {
  RepositoryBundle,
  ScannerAdapter,
  SignedDownloadResult,
  StorageAdapter,
} from '../../repositories/interfaces';
import { inspectFileMagicBytes, MAX_UPLOAD_BYTES } from '../../sanitize';
import { UnitOfWork } from '../../tx/unitOfWork';
import { formatUtcAsIst, nowUtcIso } from '../../time';
import { FileRecord, FileVersion, SessionActor } from '../../types';

export class FilePipelineService {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly storage: StorageAdapter,
    private readonly scanner: ScannerAdapter,
    private readonly notifications: NotificationService,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventBus,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async uploadFileVersion(params: {
    actor: SessionActor;
    projectId: string;
    fileId?: string;
    fileName: string;
    mime: string;
    bytes: Uint8Array;
    expectedSha256?: string;
    ownerType?: 'PROJECT' | 'IPR_REQUEST';
    ownerId?: string;
    idempotencyKey?: string;
  }): Promise<{ file: FileRecord; version: FileVersion }> {
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) {
      throw new AppError('NOT_FOUND', 'Project not found.');
    }

    const decision = allow(params.actor, 'project.file.upload', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      archived: project.archived,
      resourceType: 'PROJECT',
      resourceId: project.id,
    });
    if (!decision.allowed) {
      throw new AppError('NOT_FOUND', 'Project not found or upload not permitted.');
    }

    if (params.bytes.byteLength > MAX_UPLOAD_BYTES) {
      throw new AppError(
        'PAYLOAD_TOO_LARGE',
        `File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`
      );
    }

    // Magic-byte inspection (never trusts file extensions alone)
    const magic = inspectFileMagicBytes(params.bytes, params.mime);
    if (!magic.ok) {
      throw new AppError(
        'VALIDATION_FAILED',
        `Upload rejected by magic-byte check: ${magic.reason ?? magic.detectedType}`,
        { detectedType: magic.detectedType }
      );
    }

    // Server-side SHA-256 computation and client-supplied digest comparison
    const computedHash = await sha256Bytes(params.bytes);
    if (
      params.expectedSha256 &&
      params.expectedSha256.trim().toLowerCase() !== computedHash.toLowerCase()
    ) {
      throw new AppError(
        'VALIDATION_FAILED',
        'SHA-256 hash mismatch between client digest and uploaded bytes.',
        { expected: params.expectedSha256, computed: computedHash }
      );
    }

    // Stream through malware scanner (ClamAV port)
    const scanResult = await this.scanner.scanBytes(params.fileName, params.bytes);

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'file.upload',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        let file = params.fileId ? await this.repos.files.getById(params.fileId) : null;
        if (!file) {
          file = await this.repos.files.insert({
            id: generateUuid(),
            instituteId: project.instituteId,
            createdAt: at,
            updatedAt: at,
            createdBy: params.actor.user.id,
            ownerType: params.ownerType ?? 'PROJECT',
            ownerId: params.ownerId ?? project.id,
            projectId: project.id,
            name: params.fileName.trim(),
            currentVersionId: null,
            quarantinedFlaggedBy: null,
            quarantineReason: null,
          });
        }

        const existingVersions = await this.repos.fileVersions.listByFile(file.id);
        const nextVersionNo =
          existingVersions.length > 0
            ? Math.max(...existingVersions.map((v) => v.versionNo)) + 1
            : 1;

        // Object keys contain NO personal data or filenames.
        const bucket = scanResult.clean ? 'clean' : 'quarantine';
        const storageKey = `${bucket}/institute/${project.instituteId}/${file.ownerType.toLowerCase()}/${file.ownerId}/${file.id}/v${nextVersionNo}`;
        await this.storage.putObject({
          key: storageKey,
          bytes: params.bytes,
          mime: params.mime,
          sha256: computedHash,
          bucket,
        });

        const version = await this.repos.fileVersions.insert({
          id: generateUuid(),
          instituteId: project.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          fileId: file.id,
          projectId: project.id,
          versionNo: nextVersionNo,
          storageKey,
          size: params.bytes.byteLength,
          mime: params.mime,
          sha256: computedHash,
          uploaderId: params.actor.user.id,
          scanStatus: scanResult.clean ? 'CLEAN' : 'INFECTED',
          scanDetail: scanResult.detail,
          uploadedAt: at,
          restoredFromVersionId: null,
        });

        file = await this.repos.files.update({
          ...file,
          currentVersionId: version.id,
          quarantinedFlaggedBy: scanResult.clean ? file.quarantinedFlaggedBy : 'clamav-scanner',
          quarantineReason: scanResult.clean ? file.quarantineReason : scanResult.detail,
          updatedAt: at,
        });

        await this.repos.projects.update({
          ...project,
          lastActivityAt: at,
          stalled: false,
          updatedAt: at,
        });

        return {
          result: { file, version },
          audit: {
            action: scanResult.clean ? 'UPLOADED_FILE_VERSION' : 'QUARANTINED_INFECTED_FILE',
            recordType: 'FILE_VERSION',
            recordId: version.id,
            after: {
              projectId: project.id,
              departmentId: project.departmentId,
              fileId: file.id,
              versionNo: version.versionNo,
              sha256: version.sha256,
              scanStatus: version.scanStatus,
            },
          },
        };
      },
    });

    await this.events.publish({
      type: 'file.scan_completed',
      at: nowUtcIso(this.clock),
      instituteId: project.instituteId,
      actorId: params.actor.user.id,
      payload: {
        fileId: result.file.id,
        versionId: result.version.id,
        scanStatus: result.version.scanStatus,
      },
    });

    if (!scanResult.clean) {
      const members = (await this.repos.projectMembers.list()).filter(
        (m) => m.projectId === project.id && m.projectRole === 'OWNER' && m.active
      );
      for (const owner of members) {
        await this.notifications.notify({
          instituteId: project.instituteId,
          userId: owner.userId,
          type: 'FILE_QUARANTINED',
          title: `File quarantined: ${result.file.name}`,
          body: `Upload v${result.version.versionNo} failed malware scan and was placed in quarantine. Downloads are blocked.`,
          refType: 'FILE',
          refId: result.file.id,
          createdBy: 'clamav-scanner',
        });
      }
    }

    return result;
  }

  // Restore creates a NEW immutable version pointing at the previous object's key & hash.
  async restoreVersion(params: {
    actor: SessionActor;
    fileId: string;
    sourceVersionId: string;
    idempotencyKey?: string;
  }): Promise<FileVersion> {
    const file = await this.repos.files.getById(params.fileId);
    if (!file) throw new AppError('NOT_FOUND', 'File not found.');
    const project = await this.repos.projects.getById(file.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');

    const decision = allow(params.actor, 'project.file.upload', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      archived: project.archived,
      resourceType: 'PROJECT',
      resourceId: project.id,
    });
    if (!decision.allowed) throw new AppError('NOT_FOUND', 'File not found.');

    const source = await this.repos.fileVersions.getById(params.sourceVersionId);
    if (!source || source.fileId !== file.id) {
      throw new AppError('NOT_FOUND', 'Source version not found.');
    }
    if (source.scanStatus === 'INFECTED') {
      throw new AppError('VALIDATION_FAILED', 'Infected versions cannot be restored.');
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'file.restore',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const all = await this.repos.fileVersions.listByFile(file.id);
        const nextVersionNo = Math.max(...all.map((v) => v.versionNo)) + 1;

        const restored = await this.repos.fileVersions.insert({
          id: generateUuid(),
          instituteId: project.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          fileId: file.id,
          projectId: project.id,
          versionNo: nextVersionNo,
          storageKey: source.storageKey, // Reuses immutable object key
          size: source.size,
          mime: source.mime,
          sha256: source.sha256,
          uploaderId: params.actor.user.id,
          scanStatus: source.scanStatus,
          scanDetail: `Restored from v${source.versionNo}`,
          uploadedAt: at,
          restoredFromVersionId: source.id,
        });

        await this.repos.files.update({
          ...file,
          currentVersionId: restored.id,
          updatedAt: at,
        });

        return {
          result: restored,
          audit: {
            action: 'RESTORED_FILE_VERSION',
            recordType: 'FILE_VERSION',
            recordId: restored.id,
            after: {
              projectId: project.id,
              fileId: file.id,
              fromVersion: source.versionNo,
              newVersion: restored.versionNo,
            },
          },
        };
      },
    });
    return result;
  }

  async flagConfidentialQuarantine(params: {
    actor: SessionActor;
    fileId: string;
    reason: string;
  }): Promise<FileRecord> {
    const file = await this.repos.files.getById(params.fileId);
    if (!file) throw new AppError('NOT_FOUND', 'File not found.');
    const project = await this.repos.projects.getById(file.projectId);
    if (!project) throw new AppError('NOT_FOUND', 'Project not found.');

    const canFlag =
      allow(params.actor, 'ipr.stage.review_approve', {
        instituteId: project.instituteId,
        departmentId: project.departmentId,
        themeId: project.themeId,
        projectId: project.id,
        resourceType: 'PROJECT',
      }).allowed ||
      allow(params.actor, 'project.record.write', {
        instituteId: project.instituteId,
        departmentId: project.departmentId,
        themeId: project.themeId,
        projectId: project.id,
        resourceType: 'PROJECT',
      }).allowed;

    if (!canFlag) throw new AppError('NOT_FOUND', 'File not found.');

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'file.flag_confidential',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.files.update({
          ...file,
          quarantinedFlaggedBy: params.actor.user.id,
          quarantineReason: params.reason.trim() || 'Flagged as potential third-party confidential data.',
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: 'FLAGGED_FILE_CONFIDENTIAL',
            recordType: 'FILE',
            recordId: file.id,
            after: { projectId: project.id, reason: updated.quarantineReason },
          },
        };
      },
    });

    const owners = (await this.repos.projectMembers.list()).filter(
      (m) => m.projectId === project.id && m.projectRole === 'OWNER' && m.active
    );
    for (const owner of owners) {
      await this.notifications.notify({
        instituteId: project.instituteId,
        userId: owner.userId,
        type: 'FILE_QUARANTINED',
        title: `Review flagged file: ${file.name}`,
        body: `A reviewer flagged this file for possible third-party confidential data.`,
        refType: 'FILE',
        refId: file.id,
      });
    }
    return result;
  }

  async getSignedDownloadUrl(params: {
    actor: SessionActor;
    versionId: string;
  }): Promise<SignedDownloadResult> {
    const version = await this.repos.fileVersions.getById(params.versionId);
    if (!version) throw new AppError('NOT_FOUND', 'File version not found.');
    const file = await this.repos.files.getById(version.fileId);
    const project = await this.repos.projects.getById(version.projectId);
    if (!file || !project || project.deletedAt) throw new AppError('NOT_FOUND', 'File not found.');

    const canView = allow(params.actor, 'project.dashboard.view', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      resourceType: 'PROJECT',
      resourceId: project.id,
    });
    if (!canView.allowed) {
      throw new AppError('NOT_FOUND', 'File not found.');
    }

    if (version.scanStatus === 'INFECTED') {
      throw new AppError('FORBIDDEN', 'Infected file is quarantined and cannot be downloaded.');
    }
    if (file.quarantinedFlaggedBy) {
      throw new AppError('FORBIDDEN', 'File is quarantined pending owner action.');
    }

    const watermark = project.ipHold
      ? {
          viewerName: params.actor.user.name,
          viewerId: params.actor.user.id,
          downloadedAtIst: formatUtcAsIst(nowUtcIso(this.clock)),
          notice: `CONFIDENTIAL IP HOLD · Viewed by ${params.actor.user.name}`,
        }
      : undefined;

    // 5-minute TTL signed URL (300 s)
    const signed = await this.storage.createSignedDownloadUrl(version.storageKey, 300, watermark);

    if (project.ipHold) {
      await this.uow.run({
        actor: params.actor,
        actionName: 'file.watermarked_download',
        execute: async () => ({
          result: true,
          audit: {
            action: 'WATERMARKED_HELD_DOWNLOAD',
            recordType: 'FILE_VERSION',
            recordId: version.id,
            after: { projectId: project.id, watermarked: true },
          },
        }),
      });
    }

    return signed;
  }
}
