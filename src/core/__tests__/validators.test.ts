import { describe, expect, it } from 'vitest';
import { VALIDATOR_REGISTRY } from '../modules/moduleB/validators';
import { TemplateSection } from '../types';

const baseSection = (key: string, overrides?: Partial<TemplateSection>): TemplateSection => ({
  key,
  label: key,
  type: 'RICH_TEXT',
  required: true,
  helpText: '',
  goodExample: '',
  badExample: '',
  sourceRef: 'test',
  validators: [],
  ...overrides,
});

describe('Module B pure validators (all 9 validators)', () => {
  it('required validator flags empty values and passes non-empty', () => {
    const s = baseSection('summary');
    expect(VALIDATOR_REGISTRY.required({ section: s, value: '  ', contentJson: {}, figures: [] })).toHaveLength(1);
    expect(VALIDATOR_REGISTRY.required({ section: s, value: 'Valid content', contentJson: {}, figures: [] })).toHaveLength(0);
  });

  it('max_words and max_chars enforce configured bounds', () => {
    const sw = baseSection('title', { maxWords: 3 });
    expect(VALIDATOR_REGISTRY.max_words({ section: sw, value: 'one two three four', contentJson: {}, figures: [] })).toHaveLength(1);
    expect(VALIDATOR_REGISTRY.max_words({ section: sw, value: 'one two three', contentJson: {}, figures: [] })).toHaveLength(0);

    const sc = baseSection('code', { maxChars: 5 });
    expect(VALIDATOR_REGISTRY.max_chars({ section: sc, value: '123456', contentJson: {}, figures: [] })).toHaveLength(1);
    expect(VALIDATOR_REGISTRY.max_chars({ section: sc, value: '12345', contentJson: {}, figures: [] })).toHaveLength(0);
  });

  it('abstract_limits enforces IPO 150-word cap', () => {
    const s = baseSection('abstract', { maxWords: 150 });
    const tooLong = new Array(151).fill('word').join(' ');
    expect(VALIDATOR_REGISTRY.abstract_limits({ section: s, value: tooLong, contentJson: {}, figures: [] })).toHaveLength(1);
    expect(VALIDATOR_REGISTRY.abstract_limits({ section: s, value: 'Short concise abstract.', contentJson: {}, figures: [] })).toHaveLength(0);
  });

  it('claims_structure enforces numbered claims, single sentence, independent claim, and valid dependent refs', () => {
    const s = baseSection('claims');
    const good = '1. A tactile display comprising a piezoelectric stack.\n2. The display of claim 1, wherein standby power is below 15 mW.';
    expect(VALIDATOR_REGISTRY.claims_structure({ section: s, value: good, contentJson: {}, figures: [] })).toHaveLength(0);

    const multiSentence = '1. A device. It saves power.';
    expect(VALIDATOR_REGISTRY.claims_structure({ section: s, value: multiSentence, contentJson: {}, figures: [] }).some((i) => i.message.includes('single sentence'))).toBe(true);

    const badRef = '1. A device comprising a pin.\n2. The device of claim 5, wherein it latches.';
    expect(VALIDATOR_REGISTRY.claims_structure({ section: s, value: badRef, contentJson: {}, figures: [] }).some((i) => i.message.includes('missing or later'))).toBe(true);
  });

  it('figure_refs checks sequential numbering, cited-but-missing, and uploaded-but-uncited figures', () => {
    const s = baseSection('figures', { type: 'FIGURE' });
    const figs = [{ figureNo: 1, fileId: 'f1', fileName: 'fig1.png', caption: 'View 1', sha256: 'abc' }];
    expect(
      VALIDATOR_REGISTRY.figure_refs({
        section: s,
        value: '',
        contentJson: { detailed_description: 'As shown in Fig. 1.' },
        figures: figs,
      })
    ).toHaveLength(0);

    expect(
      VALIDATOR_REGISTRY.figure_refs({
        section: s,
        value: '',
        contentJson: { detailed_description: 'As shown in Fig. 1 and Fig. 2.' },
        figures: figs,
      }).some((i) => i.message.includes('Fig. 2'))
    ).toBe(true);

    expect(
      VALIDATOR_REGISTRY.figure_refs({
        section: s,
        value: '',
        contentJson: { detailed_description: 'No figures mentioned here.' },
        figures: figs,
      }).some((i) => i.message.includes('not cited'))
    ).toBe(true);
  });

  it('term_consistency returns ADVISORY severity (never BLOCKING)', () => {
    const s = baseSection('claims');
    const issues = VALIDATOR_REGISTRY.term_consistency({
      section: s,
      value: '',
      contentJson: {
        claims: '1. A piezoelectric microactuator array.',
        detailed_description: 'The device moves a small pin.',
      },
      figures: [],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.severity === 'ADVISORY')).toBe(true);
  });

  it('deposit_pages blocks redaction markers and insufficient page counts', () => {
    const s = baseSection('deposit_description');
    expect(
      VALIDATOR_REGISTRY.deposit_pages({
        section: s,
        value: 'total_pages: 40, included_pages: 20 [REDACTED] secret key',
        contentJson: {},
        figures: [],
      }).some((i) => i.message.includes('Redaction'))
    ).toBe(true);

    expect(
      VALIDATOR_REGISTRY.deposit_pages({
        section: s,
        value: 'total_pages: 40, included_pages: 10',
        contentJson: {},
        figures: [],
      }).some((i) => i.message.includes('require at least 20'))
    ).toBe(true);

    expect(
      VALIDATOR_REGISTRY.deposit_pages({
        section: s,
        value: 'total_pages: 12, included_pages: 12',
        contentJson: {},
        figures: [],
      })
    ).toHaveLength(0);
  });

  it('owner_declared requires Author NOC when applicant is not solely the author', () => {
    const s = baseSection('ownership');
    expect(
      VALIDATOR_REGISTRY.owner_declared({
        section: s,
        value: 'Institute filing.',
        contentJson: {},
        figures: [],
        applicantType: 'INSTITUTE',
        hasAuthorNoc: false,
      })
    ).toHaveLength(1);
    expect(
      VALIDATOR_REGISTRY.owner_declared({
        section: s,
        value: 'Institute filing with NOC.',
        contentJson: {},
        figures: [],
        applicantType: 'INSTITUTE',
        hasAuthorNoc: true,
      })
    ).toHaveLength(0);
  });

  it('disclosure_dates enforces IST YYYY-MM-DD date and venue', () => {
    const s = baseSection('disclosure');
    const bad = VALIDATOR_REGISTRY.disclosure_dates({
      section: s,
      value: '',
      contentJson: {},
      figures: [],
      ideaForm: {
        type: 'PATENT',
        title: 'T',
        problem: 'P',
        existingSolutions: 'E',
        whatIsNew: 'W',
        howItWorks: 'H',
        developmentStage: 'IDEA',
        fundingOrSponsor: 'None',
        ownershipDeclaration: 'Yes',
        collegeResourcesUsed: 'None',
        facultyGuideId: 'u-kavita',
        applicantTypeRequest: 'STUDENT',
        hasPriorDisclosure: true,
        priorPublicDisclosures: [],
        isSoftwareRelated: false,
      },
    });
    expect(bad).toHaveLength(1);
  });
});
