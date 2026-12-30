// Module B.7: Filing-ready dossier generator (PDF-ready HTML + structured data + SHA-256 hash).

import { canonicalJson, sha256String } from '../../crypto';
import { LOCALE_EN } from '../../locale/en';
import { formatUtcAsIst } from '../../time';
import {
  FeeRule,
  IprDraft,
  IprInventor,
  IprRequest,
  TemplateVersion,
} from '../../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface GeneratedDossier {
  html: string;
  hash: string;
  generatedAt: string;
  checklist: Array<{ formCode: string; label: string; amountInr: number; status: string }>;
}

export async function generateFilingDossier(params: {
  request: IprRequest;
  draft: IprDraft;
  template: TemplateVersion;
  inventors: IprInventor[];
  feeRules: FeeRule[];
  generatedAtIso: string;
}): Promise<GeneratedDossier> {
  const { request, draft, template, inventors, feeRules, generatedAtIso } = params;

  const checklist = feeRules
    .filter((f) => f.filingType === request.type)
    .slice(0, 6)
    .map((f) => ({
      formCode: f.formCode,
      label: f.label,
      amountInr: f.amountInr,
      status: f.verificationStatus,
    }));

  const sectionHtml = template.sections
    .map((s) => {
      const text = draft.contentJson[s.key] ?? '(empty)';
      return `<section><h3>${escapeHtml(s.label)}</h3><p>${escapeHtml(text)}</p></section>`;
    })
    .join('\n');

  const inventorHtml = inventors
    .map(
      (inv) =>
        `<tr><td>${escapeHtml(inv.externalName ?? inv.userId ?? 'Contributor')}</td><td>${escapeHtml(
          inv.contribution
        )}</td><td>${inv.confirmedAt ? escapeHtml(formatUtcAsIst(inv.confirmedAt)) : 'Pending'}</td><td>${escapeHtml(
          inv.confirmedHash?.slice(0, 12) ?? '-'
        )}</td></tr>`
    )
    .join('\n');

  const checklistHtml = checklist
    .map(
      (c) =>
        `<tr><td>${escapeHtml(c.formCode)}</td><td>${escapeHtml(c.label)}</td><td>INR ${c.amountInr}</td><td>${escapeHtml(
          c.status
        )}</td></tr>`
    )
    .join('\n');

  const canonicalMaterial = canonicalJson({
    requestId: request.id,
    code: request.code,
    draftId: draft.id,
    draftHash: draft.contentHash,
    inventors: inventors.map((i) => ({
      id: i.id,
      confirmedAt: i.confirmedAt,
      confirmedHash: i.confirmedHash,
    })),
    checklist,
  });

  const hash = await sha256String(canonicalMaterial);

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Filing Dossier — ${escapeHtml(request.code)}</title></head>
<body>
  <header>
    <h1>${escapeHtml(request.ideaForm.title)}</h1>
    <p>Code: ${escapeHtml(request.code)} | Track: ${escapeHtml(request.type)} | Applicant: ${escapeHtml(request.applicantType)}</p>
    <p>Generated: ${escapeHtml(formatUtcAsIst(generatedAtIso))} | Internal Record Hash: ${escapeHtml(hash)}</p>
    <p><strong>Notice:</strong> ${escapeHtml(LOCALE_EN.disclaimers.legalReviewRequired)}</p>
    <p><strong>Evidence Note:</strong> ${escapeHtml(LOCALE_EN.disclaimers.evidenceOnly)}</p>
  </header>
  ${sectionHtml}
  <h2>Figures Manifest (${draft.figures.length})</h2>
  <ul>${draft.figures
    .map((f) => `<li>Fig. ${f.figureNo}: ${escapeHtml(f.caption)} (sha256: ${escapeHtml(f.sha256.slice(0, 16))}...)</li>`)
    .join('')}</ul>
  <h2>Inventor / Author Confirmation Log</h2>
  <table><thead><tr><th>Name / ID</th><th>Contribution</th><th>Confirmed At (IST)</th><th>Hash</th></tr></thead><tbody>${inventorHtml}</tbody></table>
  <h2>Official Forms & Fee Checklist (Verify before filing)</h2>
  <table><thead><tr><th>Form</th><th>Description</th><th>Fee Tier</th><th>Verification</th></tr></thead><tbody>${checklistHtml}</tbody></table>
</body>
</html>`;

  return { html, hash, generatedAt: generatedAtIso, checklist };
}
