// Module B.4: Pure validator functions registered by name and referenced from TemplateSection.
// BLOCKING issues stop submission; ADVISORY issues warn. Experts remain the decision maker.

import {
  DraftFigure,
  IdeaFormData,
  TemplateSection,
  TemplateVersion,
  ValidationIssue,
  ValidationResult,
} from '../../types';

export interface ValidatorContext {
  section: TemplateSection;
  value: string;
  contentJson: Record<string, string>;
  figures: DraftFigure[];
  ideaForm?: IdeaFormData;
  hasAuthorNoc?: boolean;
  applicantType?: 'STUDENT' | 'INSTITUTE' | 'JOINT';
  isSoftwareCopyright?: boolean;
}

export type ValidatorFn = (ctx: ValidatorContext) => ValidationIssue[];

export function countWords(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countChars(text: string): number {
  return text.replace(/<[^>]+>/g, '').trim().length;
}

export const VALIDATOR_REGISTRY: Record<string, ValidatorFn> = {
  required: ({ section, value, figures }) => {
    if (section.type === 'FIGURE') {
      return figures.length > 0 || value.trim().length > 0
        ? []
        : [
            {
              validator: 'required',
              sectionKey: section.key,
              severity: 'BLOCKING',
              message: `${section.label} requires at least one uploaded figure or figure description.`,
            },
          ];
    }
    return value.replace(/<[^>]+>/g, '').trim().length > 0
      ? []
      : [
          {
            validator: 'required',
            sectionKey: section.key,
            severity: 'BLOCKING',
            message: `${section.label} is required before submission.`,
          },
        ];
  },

  max_words: ({ section, value }) => {
    if (!section.maxWords) return [];
    const wc = countWords(value);
    return wc <= section.maxWords
      ? []
      : [
          {
            validator: 'max_words',
            sectionKey: section.key,
            severity: 'BLOCKING',
            message: `${section.label} has ${wc} words, exceeding the limit of ${section.maxWords} words.`,
          },
        ];
  },

  max_chars: ({ section, value }) => {
    if (!section.maxChars) return [];
    const cc = countChars(value);
    return cc <= section.maxChars
      ? []
      : [
          {
            validator: 'max_chars',
            sectionKey: section.key,
            severity: 'BLOCKING',
            message: `${section.label} has ${cc} characters, exceeding the limit of ${section.maxChars}.`,
          },
        ];
  },

  abstract_limits: ({ section, value }) => {
    const limit = section.maxWords ?? 150;
    const wc = countWords(value);
    const issues: ValidationIssue[] = [];
    if (wc === 0) {
      issues.push({
        validator: 'abstract_limits',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: 'Patent abstract cannot be empty.',
      });
    } else if (wc > limit) {
      issues.push({
        validator: 'abstract_limits',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: `Abstract is ${wc} words (limit: ${limit} words per IPO Rule 13(7)).`,
      });
    }
    return issues;
  },

  claims_structure: ({ section, value }) => {
    const issues: ValidationIssue[] = [];
    const rawLines = value
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      return [
        {
          validator: 'claims_structure',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: 'At least one numbered claim is required.',
        },
      ];
    }

    const seenNumbers = new Set<number>();
    let independentCount = 0;

    for (const line of rawLines) {
      const numMatch = /^(\d+)\.\s+(.+)$/.exec(line);
      if (!numMatch) {
        issues.push({
          validator: 'claims_structure',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Claim line must start with a claim number ("1. ..."): "${line.slice(0, 40)}"`,
        });
        continue;
      }
      const claimNo = Number(numMatch[1]);
      const body = numMatch[2];
      seenNumbers.add(claimNo);

      // Single-sentence rule: allow trailing period and abbreviations like "Fig." / "No." / "e.g."
      const stripped = body
        .replace(/\b(Fig|No|e\.g|i\.e|vs|Dr|Mr|Ms)\./gi, '$1')
        .replace(/\d+\.\d+/g, '0');
      const sentenceEnds = (stripped.match(/[.!?]+(?:\s|$)/g) ?? []).length;
      if (sentenceEnds > 1) {
        issues.push({
          validator: 'claims_structure',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Claim ${claimNo} must be drafted as a single sentence.`,
        });
      }

      // Check dependent claim references
      const depMatch = /\bclaim\s+(\d+)\b/i.exec(body);
      if (depMatch) {
        const target = Number(depMatch[1]);
        if (target >= claimNo || !seenNumbers.has(target)) {
          issues.push({
            validator: 'claims_structure',
            sectionKey: section.key,
            severity: 'BLOCKING',
            message: `Dependent claim ${claimNo} references missing or later claim ${target}.`,
          });
        }
      } else {
        independentCount += 1;
      }
    }

    if (independentCount === 0 && rawLines.length > 0) {
      issues.push({
        validator: 'claims_structure',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: 'At least one independent claim (not referencing another claim) is required.',
      });
    }

    return issues;
  },

  figure_refs: ({ section, contentJson, figures }) => {
    const issues: ValidationIssue[] = [];
    const allText = Object.values(contentJson).join('\n');
    const citedSet = new Set<number>();
    const regex = /\bFig(?:ure)?\.?\s*(\d+)\b/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(allText)) !== null) {
      citedSet.add(Number(match[1]));
    }

    const uploadedNums = figures.map((f) => f.figureNo).sort((a, b) => a - b);
    const uploadedSet = new Set(uploadedNums);

    // Sequential numbering check
    for (let i = 0; i < uploadedNums.length; i++) {
      if (uploadedNums[i] !== i + 1) {
        issues.push({
          validator: 'figure_refs',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Uploaded figures must be numbered sequentially starting at 1 (found ${uploadedNums.join(', ')}).`,
        });
        break;
      }
    }

    // Every cited figure must exist
    for (const cited of citedSet) {
      if (!uploadedSet.has(cited)) {
        issues.push({
          validator: 'figure_refs',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Text cites Fig. ${cited}, which has not been uploaded.`,
        });
      }
    }

    // Every uploaded figure must be cited
    for (const num of uploadedNums) {
      if (!citedSet.has(num)) {
        issues.push({
          validator: 'figure_refs',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Uploaded Fig. ${num} is not cited anywhere in the specification text.`,
        });
      }
    }

    return issues;
  },

  // ADVISORY only: checks that key technical terms in claims also appear in detailed description.
  term_consistency: ({ section, contentJson }) => {
    const claims = contentJson.claims ?? '';
    const desc = (contentJson.detailed_description ?? contentJson.description ?? '').toLowerCase();
    if (!claims.trim() || !desc.trim()) return [];

    const stop = new Set([
      'claim', 'claims', 'comprising', 'wherein', 'thereof', 'further', 'configured',
      'according', 'plurality', 'present', 'invention', 'method', 'system', 'module',
      'device', 'apparatus', 'first', 'second', 'least', 'about', 'through', 'between',
    ]);
    const words = claims
      .toLowerCase()
      .replace(/[^a-z\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 6 && !stop.has(w));
    const uniqueTerms = Array.from(new Set(words)).slice(0, 12);
    const missing = uniqueTerms.filter((t) => !desc.includes(t));

    if (missing.length === 0) return [];
    return [
      {
        validator: 'term_consistency',
        sectionKey: section.key,
        severity: 'ADVISORY',
        message: `Advisory antecedent check: claim term(s) not spotted verbatim in description: ${missing.slice(0, 5).join(', ')}.`,
      },
    ];
  },

  // Software copyright deposit rule: first 10 + last 10 pages, OR full code if < 20 pages; NO redaction markers.
  deposit_pages: ({ section, value }) => {
    const issues: ValidationIssue[] = [];
    const lower = value.toLowerCase();

    // Detect redaction markers (researched rule says no blocking out of code)
    if (
      /\[REDACTED\]|██████|\*\*\*REDACTED\*\*\*|<<BLACKED OUT>>/i.test(value) ||
      lower.includes('redacted for confidentiality')
    ) {
      issues.push({
        validator: 'deposit_pages',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message:
          'Redaction markers detected in software source deposit. Under researched Rule 70(5), blocking out code is not permitted; discuss patent or trade-secret options with the IPR Coordinator.',
      });
    }

    const totalPagesMatch = /total[_\s-]*pages\s*[:=]\s*(\d+)/i.exec(value);
    const includedMatch = /included[_\s-]*pages\s*[:=]\s*(\d+)/i.exec(value);
    if (totalPagesMatch) {
      const total = Number(totalPagesMatch[1]);
      const included = includedMatch ? Number(includedMatch[1]) : 0;
      const required = total < 20 ? total : 20; // Full code if <20, else first 10 + last 10
      if (included < required) {
        issues.push({
          validator: 'deposit_pages',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: `Software deposit covers ${included} page(s); require at least ${required} page(s) (${total < 20 ? 'complete code for <20 pages' : 'first 10 and last 10 pages'}).`,
        });
      }
    }
    return issues;
  },

  owner_declared: ({ section, value, applicantType, hasAuthorNoc }) => {
    const issues: ValidationIssue[] = [];
    if (!value.trim()) {
      issues.push({
        validator: 'owner_declared',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: 'Ownership declaration must state author/inventor rights, funding, and institute resource usage.',
      });
    }
    if ((applicantType === 'INSTITUTE' || applicantType === 'JOINT') && hasAuthorNoc === false) {
      issues.push({
        validator: 'owner_declared',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: 'Author No-Objection Certificate (NOC) is required when the applicant is not solely the author.',
      });
    }
    return issues;
  },

  disclosure_dates: ({ section, ideaForm, value }) => {
    const issues: ValidationIssue[] = [];
    if (ideaForm) {
      if (ideaForm.hasPriorDisclosure && ideaForm.priorPublicDisclosures.length === 0) {
        issues.push({
          validator: 'disclosure_dates',
          sectionKey: section.key,
          severity: 'BLOCKING',
          message: 'Prior public disclosure marked Yes — at least one entry with date and venue is required.',
        });
      }
      for (const entry of ideaForm.priorPublicDisclosures) {
        if (!entry.date || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !entry.venue.trim()) {
          issues.push({
            validator: 'disclosure_dates',
            sectionKey: section.key,
            severity: 'BLOCKING',
            message: 'Every prior public disclosure must include an IST date (YYYY-MM-DD) and venue.',
          });
        }
      }
      return issues;
    }
    if (value.toLowerCase().includes('yes') && !/\d{4}-\d{2}-\d{2}/.test(value)) {
      issues.push({
        validator: 'disclosure_dates',
        sectionKey: section.key,
        severity: 'BLOCKING',
        message: 'Provide YYYY-MM-DD date and venue for each disclosed item.',
      });
    }
    return issues;
  },
};

export function validateDraftAgainstTemplate(params: {
  template: TemplateVersion;
  contentJson: Record<string, string>;
  figures: DraftFigure[];
  ideaForm?: IdeaFormData;
  hasAuthorNoc?: boolean;
  applicantType?: 'STUDENT' | 'INSTITUTE' | 'JOINT';
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const counts: Record<string, { words: number; chars: number }> = {};

  for (const section of params.template.sections) {
    const value = params.contentJson[section.key] ?? '';
    counts[section.key] = {
      words: countWords(value),
      chars: countChars(value),
    };

    const validatorNames = new Set(section.validators);
    if (section.required && !validatorNames.has('required')) {
      validatorNames.add('required');
    }
    if (section.maxWords && !validatorNames.has('max_words')) {
      validatorNames.add('max_words');
    }
    if (section.maxChars && !validatorNames.has('max_chars')) {
      validatorNames.add('max_chars');
    }

    for (const name of validatorNames) {
      const fn = VALIDATOR_REGISTRY[name];
      if (!fn) continue;
      issues.push(
        ...fn({
          section,
          value,
          contentJson: params.contentJson,
          figures: params.figures,
          ideaForm: params.ideaForm,
          hasAuthorNoc: params.hasAuthorNoc,
          applicantType: params.applicantType,
        })
      );
    }
  }

  const blockingCount = issues.filter((i) => i.severity === 'BLOCKING').length;
  const advisoryCount = issues.filter((i) => i.severity === 'ADVISORY').length;

  return {
    passed: blockingCount === 0,
    blockingCount,
    advisoryCount,
    issues,
    counts,
    checkedAt: new Date().toISOString(),
  };
}
