import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';

const enc = new TextEncoder();

describe('Module A file pipeline security & immutability', () => {
  it('rejects SHA-256 hash mismatches and executable magic bytes (PE/ELF/shebang)', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const owner = await core.auth.buildActor('u-aarav', false);

    // Hash mismatch
    await expect(
      core.filePipeline.uploadFileVersion({
        actor: owner,
        projectId: 'proj-braille',
        fileName: 'notes.txt',
        mime: 'text/plain',
        bytes: enc.encode('Clean lab notes'),
        expectedSha256: '0000000000000000000000000000000000000000000000000000000000000000',
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    // ELF magic bytes disguised as .txt
    const elfBytes = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]);
    await expect(
      core.filePipeline.uploadFileVersion({
        actor: owner,
        projectId: 'proj-braille',
        fileName: 'fake.txt',
        mime: 'text/plain',
        bytes: elfBytes,
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    // PE/MZ header disguised as .pdf
    const peBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    await expect(
      core.filePipeline.uploadFileVersion({
        actor: owner,
        projectId: 'proj-braille',
        fileName: 'fake.pdf',
        mime: 'application/pdf',
        bytes: peBytes,
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    // Shebang script disguised as .txt
    await expect(
      core.filePipeline.uploadFileVersion({
        actor: owner,
        projectId: 'proj-braille',
        fileName: 'script.txt',
        mime: 'text/plain',
        bytes: enc.encode('#!/bin/bash\necho pwned\n'),
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('quarantines EICAR infected uploads and blocks downloads', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const owner = await core.auth.buildActor('u-aarav', false);

    const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
    const out = await core.filePipeline.uploadFileVersion({
      actor: owner,
      projectId: 'proj-braille',
      fileName: 'eicar.txt',
      mime: 'text/plain',
      bytes: enc.encode(eicar),
    });

    expect(out.version.scanStatus).toBe('INFECTED');
    await expect(
      core.filePipeline.getSignedDownloadUrl({
        actor: owner,
        versionId: out.version.id,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('creates a new immutable version on restore and rejects mutating file_versions rows', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const owner = await core.auth.buildActor('u-aarav', false);

    const v1 = await core.filePipeline.uploadFileVersion({
      actor: owner,
      projectId: 'proj-braille',
      fileName: 'spec.txt',
      mime: 'text/plain',
      bytes: enc.encode('Revision one'),
    });
    const v2 = await core.filePipeline.uploadFileVersion({
      actor: owner,
      projectId: 'proj-braille',
      fileId: v1.file.id,
      fileName: 'spec.txt',
      mime: 'text/plain',
      bytes: enc.encode('Revision two'),
    });
    expect(v2.version.versionNo).toBe(2);

    // Restoring v1 creates v3 without deleting or mutating v1 or v2
    const restored = await core.filePipeline.restoreVersion({
      actor: owner,
      fileId: v1.file.id,
      sourceVersionId: v1.version.id,
    });
    expect(restored.versionNo).toBe(3);
    expect(restored.sha256).toBe(v1.version.sha256);
    expect(restored.restoredFromVersionId).toBe(v1.version.id);

    // Direct insert-only check
    await expect(core.repos.fileVersions.update(v1.version)).rejects.toThrow();
    await expect(core.repos.fileVersions.delete(v1.version.id)).rejects.toThrow();

    // Clean held-project download produces watermarked 5-minute signed URL
    const dl = await core.filePipeline.getSignedDownloadUrl({
      actor: owner,
      versionId: v1.version.id,
    });
    expect(dl.watermark?.notice).toContain('IP HOLD');
  });
});
