// Complete demo seed data:
// - 1 Institute, 3 Departments, 4 Themes
// - Users covering ALL 10 roles (including an UNDER_18 student without guardian consent)
// - 12 Projects across statuses & visibilities (including IP-held and public showcase)
// - IPR requests at every stage across BOTH Patent & Copyright tracks
// - Starter TemplateVersions v1 (Patent Draft 1 & 2, Copyright Draft 1 & 2)
// - Fee & Deadline rules from 19 Nov 2026 research (flagged UNVERIFIED / CONFLICTING / LAW_FIRM_SOURCE)
// - 1 IIC Cycle Rubric Config (1 Sep 2026 – 31 Aug 2027)
// - Expiring role assignment & sample verifiable SHA-256 audit chain

import { AuditService } from '../audit/auditService';
import { sha256String } from '../crypto';
import { RepositoryBundle } from '../repositories/interfaces';
import { addCalendarOffset, toIstCalendarDate } from '../time';
import {
  Department,
  FeeRule,
  DeadlineRule,
  Institute,
  IprRequest,
  Project,
  RubricConfig,
  TemplateVersion,
  Theme,
  User,
} from '../types';

export const SEED_INSTITUTE_ID = 'inst-iic-demo';

export async function seedDatabase(
  repos: RepositoryBundle,
  audit: AuditService,
  clock: () => Date = () => new Date()
): Promise<void> {
  const now = clock().toISOString();
  const todayIst = toIstCalendarDate(now);
  const in10Days = addCalendarOffset(todayIst, 10, 'DAYS');
  const stalePast = '2026-03-10'; // >6 months older than Nov/Dec 2026 for testing staleness UI

  // 1. Institute
  const institute: Institute = {
    id: SEED_INSTITUTE_ID,
    instituteId: SEED_INSTITUTE_ID,
    createdAt: now,
    updatedAt: now,
    createdBy: 'system',
    name: 'Sahyadri Institute of Engineering & Innovation',
    code: 'SIEI-IIC',
    allowedEmailDomains: ['college.ac.in'],
    currentIicCycle: '2026-27',
    stalledThresholdDays: 30,
    signatureMethod: 'IN_APP_HASH',
    retentionConfig: {
      activeProjectsYearsAfterEnrollment: 3,
      iprRecordsYearsAfterClose: 7,
      auditLogsMinDays: 365,
      evidenceExportsDays: 30,
      dpdpRequestResponseDays: 90,
      note: 'Placeholder schedule under DPDP Rules 2025 — confirm with college legal counsel.',
    },
  };
  await repos.institutes.insert(institute);

  // 2. Three Departments
  const departments: Department[] = [
    { id: 'dept-cse', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Computer Science & Engineering', code: 'CSE' },
    { id: 'dept-ece', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Electronics & Communication', code: 'ECE' },
    { id: 'dept-mech', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Mechanical Engineering', code: 'MECH' },
  ];
  for (const d of departments) await repos.departments.insert(d);

  // 3. Four Themes
  const themes: Theme[] = [
    { id: 'theme-assistive', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Assistive & Inclusive Tech', code: 'AST', description: 'Accessible hardware and STEM education aids.' },
    { id: 'theme-agri', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Climate-Smart AgriTech', code: 'AGR', description: 'Precision irrigation, drying, and post-harvest systems.' },
    { id: 'theme-health', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Rural Diagnostics & Health', code: 'HLT', description: 'Low-power diagnostics and water safety sensors.' },
    { id: 'theme-clean', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', name: 'Circular Energy & CleanTech', code: 'CLN', description: 'Thermal storage, solar microgrids, and waste recovery.' },
  ];
  for (const t of themes) await repos.themes.insert(t);

  // 4. Users covering ALL 10 roles + under-18 contributor without guardian consent
  const users: User[] = [
    { id: 'u-aarav', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'aarav.mehta@college.ac.in', name: 'Aarav Mehta', initials: 'AM', departmentId: 'dept-cse', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: false, deletedAt: null, authSubject: 'sso:aarav' },
    { id: 'u-ananya', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'ananya.sharma@college.ac.in', name: 'Ananya Sharma', initials: 'AS', departmentId: 'dept-ece', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: false, deletedAt: null, authSubject: 'sso:ananya' },
    { id: 'u-rohan', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'rohan.deshmukh@college.ac.in', name: 'Rohan Deshmukh', initials: 'RD', departmentId: 'dept-mech', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: false, deletedAt: null, authSubject: 'sso:rohan' },
    { id: 'u-minor', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'diya.minor@college.ac.in', name: 'Diya Kulkarni', initials: 'DK', departmentId: 'dept-mech', status: 'ACTIVE', dobBand: 'UNDER_18', isExternal: false, mfaVerified: false, deletedAt: null, authSubject: 'sso:diya' },
    { id: 'u-priya', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'priya.joshi@college.ac.in', name: 'Priya Joshi', initials: 'PJ', departmentId: 'dept-ece', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: false, deletedAt: null, authSubject: 'sso:priya' },
    { id: 'u-kavita', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'kavita.rao@college.ac.in', name: 'Dr. Kavita Rao', initials: 'KR', departmentId: 'dept-ece', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:kavita' },
    { id: 'u-meera', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'meera.iyer@college.ac.in', name: 'Dr. Meera Iyer', initials: 'MI', departmentId: 'dept-mech', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:meera' },
    { id: 'u-head-cse', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'head.cse@college.ac.in', name: 'Dr. Arvind Menon', initials: 'AM', departmentId: 'dept-cse', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:headcse' },
    { id: 'u-ipr-coord', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'ipr.coord@college.ac.in', name: 'Dr. Neha Verma', initials: 'NV', departmentId: 'dept-ece', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:iprcoord' },
    { id: 'u-expert', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'patent.expert@college.ac.in', name: 'Adv. Rajesh Kulkarni', initials: 'RK', departmentId: 'dept-cse', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: true, mfaVerified: true, deletedAt: null, authSubject: 'ext:expert' },
    { id: 'u-convener', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'siddharth.nair@college.ac.in', name: 'Prof. Siddharth Nair', initials: 'SN', departmentId: 'dept-cse', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:convener' },
    { id: 'u-vp', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'vp.iic@college.ac.in', name: 'Dr. Sunita Patil', initials: 'SP', departmentId: 'dept-ece', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:vp' },
    { id: 'u-president', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'president.iic@college.ac.in', name: 'Dr. Vikram Deshpande', initials: 'VD', departmentId: 'dept-mech', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:president' },
    { id: 'u-super', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', email: 'it.admin@college.ac.in', name: 'Karan Malhotra', initials: 'KM', departmentId: 'dept-cse', status: 'ACTIVE', dobBand: '18_PLUS', isExternal: false, mfaVerified: true, deletedAt: null, authSubject: 'sso:super' },
  ];
  for (const u of users) await repos.users.insert(u);

  // Role assignments (including expiring in 10 days & one already expired for testing)
  const assignments = [
    { id: 'ra-kavita-mentor', userId: 'u-kavita', role: 'FACULTY_MENTOR' as const, scopeType: 'DEPARTMENT' as const, scopeId: 'dept-ece', startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-meera-mentor', userId: 'u-meera', role: 'FACULTY_MENTOR' as const, scopeType: 'DEPARTMENT' as const, scopeId: 'dept-mech', startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-head-cse', userId: 'u-head-cse', role: 'INNOVATION_HEAD' as const, scopeType: 'DEPARTMENT' as const, scopeId: 'dept-cse', startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-ipr-coord', userId: 'u-ipr-coord', role: 'IPR_COORDINATOR' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-expert-expiring', userId: 'u-expert', role: 'IP_EXPERT' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: in10Days },
    { id: 'ra-convener', userId: 'u-convener', role: 'CONVENER' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-vp', userId: 'u-vp', role: 'VICE_PRESIDENT' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-president', userId: 'u-president', role: 'PRESIDENT' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: '2027-08-31' },
    { id: 'ra-super', userId: 'u-super', role: 'SUPER_ADMIN' as const, scopeType: 'INSTITUTE' as const, scopeId: SEED_INSTITUTE_ID, startsOn: '2026-09-01', endsOn: '2027-08-31' },
    // Already expired scope to verify zero-job dynamic exclusion
    { id: 'ra-expired', userId: 'u-priya', role: 'INNOVATION_HEAD' as const, scopeType: 'DEPARTMENT' as const, scopeId: 'dept-mech', startsOn: '2025-09-01', endsOn: '2026-08-31' },
  ];
  for (const a of assignments) {
    await repos.roleAssignments.insert({
      ...a,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: 'u-super',
      grantedBy: 'u-super',
    });
  }

  // Record DPDP notice consents for seeded users (except u-minor has NO guardian consent)
  for (const u of users) {
    await repos.consents.insert({
      id: `cons-notice-${u.id}`,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: u.id,
      userId: u.id,
      purpose: 'DPDP_NOTICE',
      guardianRef: null,
      givenAt: now,
      withdrawnAt: null,
      policyVersion: '2026-11.v1',
    });
  }

  // 5. Seed Starter Templates v1 (Patent Draft 1 & 2, Copyright Draft 1 & 2)
  const templates: TemplateVersion[] = [
    {
      id: 'tpl-pat-d1-v1',
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: 'u-ipr-coord',
      templateKey: 'PATENT_DRAFT_1',
      filingType: 'PATENT',
      stage: 1,
      version: 1,
      title: 'Indian Patent Provisional Draft 1 (Starter)',
      notice: 'Starter format, replace with college formats.',
      effectiveFrom: '2026-11-19',
      effectiveTo: null,
      published: true,
      publishedAt: now,
      sections: [
        { key: 'title', label: 'Title of Invention', type: 'SHORT_TEXT', required: true, maxWords: 15, helpText: 'Concise technical title under 15 words; no brand names.', goodExample: 'Refreshable Piezoelectric Tactile Braille Display Module', badExample: 'Best Smart Braille Pad Ever', sourceRef: 'IPO Rule 13(1) (starter format)', validators: ['required', 'max_words'] },
        { key: 'field', label: 'Field of Invention', type: 'RICH_TEXT', required: true, maxWords: 150, helpText: 'Specify the technical domain and IPC class if known.', goodExample: 'Relates to assistive tactile hardware and bistable actuators.', badExample: 'Helps students read better.', sourceRef: 'Form 2 starter format', validators: ['required'] },
        { key: 'background', label: 'Background & Prior Art', type: 'RICH_TEXT', required: true, maxWords: 400, helpText: 'Summarize limitations in existing approaches neutrally.', goodExample: 'Solenoid arrays require continuous bias exceeding 400 mW.', badExample: 'Old pads are awful and expensive.', sourceRef: 'Form 2 starter format', validators: ['required'] },
        { key: 'summary', label: 'Summary of Invention', type: 'RICH_TEXT', required: true, maxWords: 300, helpText: 'Highlight core mechanism and measurable technical gain.', goodExample: 'A bistable flexural latch reduces standby power below 15 mW.', badExample: 'It works like magic.', sourceRef: 'Form 2 starter format', validators: ['required'] },
        { key: 'detailed_description', label: 'Detailed Description', type: 'RICH_TEXT', required: true, maxWords: 1200, helpText: 'Describe embodiment so a skilled engineer can reproduce it.', goodExample: 'Referring to Fig. 1, actuator stack (12) drives pin (14).', badExample: 'Wire up a chip and run code.', sourceRef: 'Form 2 starter format', validators: ['required'] },
        { key: 'drawings_brief', label: 'Brief Description of Drawings', type: 'RICH_TEXT', required: true, maxWords: 200, helpText: 'List each uploaded figure sequentially (Fig. 1, Fig. 2).', goodExample: 'Fig. 1 shows an isometric view of module (10).', badExample: 'See pictures below.', sourceRef: 'IPO Drawing Guidelines (starter)', validators: ['required', 'figure_refs'] },
        { key: 'figures', label: 'Figures', type: 'FIGURE', required: true, helpText: 'Upload clean B&W line drawings with reference numerals.', goodExample: 'Fig. 1 cutaway diagram', badExample: 'Color marketing photo', sourceRef: 'IPO Rule 15 (starter format)', validators: ['required', 'figure_refs'] },
        { key: 'claims', label: 'Claims (Optional in Provisional)', type: 'RICH_TEXT', required: false, helpText: 'Optional in provisional filings; useful for early scoping.', goodExample: '1. A tactile module comprising a piezoelectric stack.', badExample: 'I claim nobody can copy my idea.', sourceRef: 'IPO Form 2 (starter)', validators: [] },
      ],
    },
    {
      id: 'tpl-pat-d2-v1',
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: 'u-ipr-coord',
      templateKey: 'PATENT_DRAFT_2',
      filingType: 'PATENT',
      stage: 2,
      version: 1,
      title: 'Indian Patent Complete Specification Draft 2 (Starter)',
      notice: 'Starter format, replace with college formats.',
      effectiveFrom: '2026-11-19',
      effectiveTo: null,
      published: true,
      publishedAt: now,
      sections: [
        { key: 'title', label: 'Title of Invention', type: 'SHORT_TEXT', required: true, maxWords: 15, helpText: 'Technical title under 15 words.', goodExample: 'Refreshable Piezoelectric Tactile Braille Display Module', badExample: 'Smart EduPad', sourceRef: 'IPO Rule 13(1) (starter)', validators: ['required', 'max_words'] },
        { key: 'field', label: 'Field of Invention', type: 'RICH_TEXT', required: true, helpText: 'Technical domain.', goodExample: 'Assistive tactile output modules.', badExample: 'EdTech market.', sourceRef: 'IPO Form 2 (starter)', validators: ['required'] },
        { key: 'background', label: 'Background', type: 'RICH_TEXT', required: true, helpText: 'Prior art shortcomings.', goodExample: 'Continuous holding current increases heat.', badExample: 'Competitors are outdated.', sourceRef: 'IPO Form 2 (starter)', validators: ['required'] },
        { key: 'objects', label: 'Objects of Invention', type: 'RICH_TEXT', required: true, helpText: 'Clear technical objectives.', goodExample: 'To latch pin displacement mechanically.', badExample: 'To earn revenue.', sourceRef: 'IPO Form 2 (starter)', validators: ['required'] },
        { key: 'summary', label: 'Summary', type: 'RICH_TEXT', required: true, helpText: 'High-level technical solution.', goodExample: 'Uses row-multiplexed piezo actuation.', badExample: 'Saves money everywhere.', sourceRef: 'IPO Form 2 (starter)', validators: ['required'] },
        { key: 'drawings_brief', label: 'Brief Description of Drawings', type: 'RICH_TEXT', required: true, helpText: 'One line per figure.', goodExample: 'Fig. 1 shows isometric view.', badExample: 'Nice diagram.', sourceRef: 'IPO Form 2 (starter)', validators: ['required', 'figure_refs'] },
        { key: 'detailed_description', label: 'Detailed Description', type: 'RICH_TEXT', required: true, helpText: 'Complete enablement referencing every numeral.', goodExample: 'As shown in Fig. 1, actuator (12) latches pin (14).', badExample: 'Standard circuit.', sourceRef: 'IPO Form 2 (starter)', validators: ['required'] },
        { key: 'claims', label: 'Claims (Numbered)', type: 'RICH_TEXT', required: true, helpText: 'Numbered claims; single sentence each; dependent claims reference existing claims.', goodExample: '1. A tactile module comprising an actuator array.\n2. The module of claim 1, wherein standby power is below 15 mW.', badExample: 'My device is great. It saves power.', sourceRef: 'IPO Section 10(4)(c) (starter)', validators: ['required', 'claims_structure', 'term_consistency'] },
        { key: 'abstract', label: 'Abstract', type: 'RICH_TEXT', required: true, maxWords: 150, helpText: 'Maximum 150 words; cite reference numerals.', goodExample: 'A tactile Braille display module (10)... [Fig. 1]', badExample: 'World’s best affordable gadget...', sourceRef: 'IPO Rule 13(7) (starter)', validators: ['required', 'abstract_limits'] },
        { key: 'figures', label: 'Drawings Numbered', type: 'FIGURE', required: true, helpText: 'Sequential numbered drawings.', goodExample: 'Fig. 1, Fig. 2', badExample: 'Unnumbered sketch', sourceRef: 'IPO Rule 15 (starter)', validators: ['required', 'figure_refs'] },
      ],
    },
    {
      id: 'tpl-cop-d1-v1',
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: 'u-ipr-coord',
      templateKey: 'COPYRIGHT_DRAFT_1',
      filingType: 'COPYRIGHT',
      stage: 1,
      version: 1,
      title: 'Copyright Form XIV Draft 1 (Starter)',
      notice: 'Starter format, replace with college formats.',
      effectiveFrom: '2026-11-19',
      effectiveTo: null,
      published: true,
      publishedAt: now,
      sections: [
        { key: 'applicant_details', label: 'Applicant & Work Details', type: 'RICH_TEXT', required: true, helpText: 'Form XIV applicant name, role, and title of the work.', goodExample: 'Applicant: Sahyadri Institute; Work: Smart Drip Controller Firmware', badExample: 'Our team code', sourceRef: 'Copyright Form XIV (starter)', validators: ['required'] },
        { key: 'statement_particulars', label: 'Statement of Particulars Draft', type: 'RICH_TEXT', required: true, helpText: 'Nature of interest, class of work, and title.', goodExample: 'Computer software literary work v1.0.', badExample: 'App', sourceRef: 'Form XIV SoP (starter)', validators: ['required'] },
        { key: 'work_category', label: 'Work Category', type: 'CHOICE', required: true, choices: ['Literary / Software', 'Artistic', 'Musical', 'Dramatic', 'Cinematograph'], helpText: 'Select Copyright Office work class.', goodExample: 'Literary / Software', badExample: 'General', sourceRef: 'Copyright Rules 2013 (starter)', validators: ['required'] },
        { key: 'language', label: 'Language', type: 'SHORT_TEXT', required: true, helpText: 'Natural or programming language(s).', goodExample: 'English / C++', badExample: 'Code', sourceRef: 'Form XIV (starter)', validators: ['required'] },
        { key: 'publication_status', label: 'Published / Unpublished', type: 'CHOICE', required: true, choices: ['Unpublished', 'Published'], helpText: 'Include year and country if published.', goodExample: 'Unpublished', badExample: 'Maybe', sourceRef: 'Form XIV (starter)', validators: ['required'] },
        { key: 'author_details', label: 'Author Details', type: 'RICH_TEXT', required: true, helpText: 'List every author name, address band, and contribution.', goodExample: 'Rohan Deshmukh (50%), Ananya Sharma (50%).', badExample: 'Students', sourceRef: 'Form XIV (starter)', validators: ['required'] },
        { key: 'ownership', label: 'Ownership Declaration', type: 'RICH_TEXT', required: true, helpText: 'Address s.17 default author ownership vs institute/sponsor policy.', goodExample: 'Authors assign institutional filing consent under policy.', badExample: 'College owns it maybe', sourceRef: 'Copyright Act s.17 (starter)', validators: ['required', 'owner_declared'] },
        { key: 'deposit_description', label: 'Work Deposit Description', type: 'RICH_TEXT', required: true, helpText: 'For software: first 10 + last 10 pages, or full code if under 20 pages. No redaction.', goodExample: 'total_pages: 48, included_pages: 20 (first 10 + last 10, unredacted).', badExample: '[REDACTED] secret functions', sourceRef: 'Copyright Rule 70(5) (starter — mixed sources)', validators: ['required', 'deposit_pages'] },
      ],
    },
    {
      id: 'tpl-cop-d2-v1',
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: 'u-ipr-coord',
      templateKey: 'COPYRIGHT_DRAFT_2',
      filingType: 'COPYRIGHT',
      stage: 2,
      version: 1,
      title: 'Copyright Final Deposit Draft 2 (Starter)',
      notice: 'Starter format, replace with college formats.',
      effectiveFrom: '2026-11-19',
      effectiveTo: null,
      published: true,
      publishedAt: now,
      sections: [
        { key: 'final_deposit', label: 'Final Work Deposit', type: 'RICH_TEXT', required: true, helpText: 'Confirm complete unredacted deposit pages.', goodExample: 'total_pages: 16, included_pages: 16 (complete source).', badExample: 'total_pages: 40, included_pages: 5', sourceRef: 'Copyright Rule 70(5) (starter)', validators: ['required', 'deposit_pages'] },
        { key: 'further_particulars', label: 'Statement of Further Particulars', type: 'RICH_TEXT', required: true, helpText: 'Originality statement and prior-work attribution.', goodExample: 'Original work authored without infringing third-party code.', badExample: 'Copied from repo', sourceRef: 'Form XIV SoFP (starter)', validators: ['required'] },
        { key: 'author_noc', label: 'Author No-Objection Certificate (NOC)', type: 'RICH_TEXT', required: false, helpText: 'Required when applicant is not solely the author.', goodExample: 'Signed NOC PDF reference attached (sha256: ...).', badExample: 'Will send later', sourceRef: 'Copyright Office practice (law-firm sources)', validators: ['owner_declared'] },
      ],
    },
  ];
  for (const tpl of templates) await repos.templateVersions.insert(tpl);

  // 6. Deadline & Fee Rules (researched 19 Nov 2026 — explicitly flagged!)
  const deadlineRules: DeadlineRule[] = [
    { id: 'dl-pat-complete', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', triggerEvent: 'PROVISIONAL_FILED', offsetValue: 12, offsetUnit: 'MONTHS', label: 'Complete specification due (12 mo after provisional)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'CONFLICTING', notes: 'Conflicting sources on 3-month extension under s.9(3); confirm with counsel.' },
    { id: 'dl-pat-rfe', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', triggerEvent: 'APPLICATION_FILED', offsetValue: 31, offsetUnit: 'MONTHS', label: 'Request for Examination (Form 18) — 31 months', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'LAW_FIRM_SOURCE', notes: '2024 amendments shortened RFE window to 31 months.' },
    { id: 'dl-pat-form3', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', triggerEvent: 'FIRST_EXAMINATION_REPORT', offsetValue: 3, offsetUnit: 'MONTHS', label: 'Form 3 statement (3 mo from FER)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'LAW_FIRM_SOURCE', notes: 'Foreign filing status update.' },
    { id: 'dl-pat-form27', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', triggerEvent: 'APPLICATION_FILED', offsetValue: 3, offsetUnit: 'YEARS', label: 'Form 27 working statement (every 3 yrs)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: stalePast, verificationStatus: 'UNVERIFIED', notes: 'Stale example (>6 months) demonstrating coordinator warning.' },
    { id: 'dl-cop-obj', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'COPYRIGHT', triggerEvent: 'DIARY_NUMBER_ISSUED', offsetValue: 30, offsetUnit: 'DAYS', label: '30-day statutory objection window', sourceUrl: 'https://copyright.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'OFFICIAL_FAQ', notes: 'About 2–3 months overall per official FAQ.' },
  ];
  for (const r of deadlineRules) await repos.deadlineRules.insert(r);

  const feeRules: FeeRule[] = [
    { id: 'fee-cop-500', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'COPYRIGHT', formCode: 'Form XIV', applicantTier: 'NATURAL_PERSON_OR_EDU', amountInr: 500, label: 'Literary, dramatic, musical, artistic, or software work (1 work/app)', sourceUrl: 'https://copyright.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'LAW_FIRM_SOURCE', notes: 'Confirm on Copyright Office portal before payment.' },
    { id: 'fee-cop-2000', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'COPYRIGHT', formCode: 'Form XIV (Goods)', applicantTier: 'GOODS_ARTISTIC', amountInr: 2000, label: 'Artistic work used with goods/services', sourceUrl: 'https://copyright.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'LAW_FIRM_SOURCE', notes: 'Confirm on Copyright Office portal.' },
    { id: 'fee-pat-f1-edu', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', formCode: 'Form 1', applicantTier: 'NATURAL_PERSON_OR_EDU', amountInr: 1600, label: 'Application for grant (e-filed, natural person/startup/small entity/edu)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'UNVERIFIED', notes: 'IP India lists First Schedule dated 31 Jul 2026 not opened.' },
    { id: 'fee-pat-f1-other', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', formCode: 'Form 1', applicantTier: 'OTHER', amountInr: 8000, label: 'Application for grant (e-filed, others)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'UNVERIFIED', notes: 'Verify against latest First Schedule.' },
    { id: 'fee-pat-f18-edu', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', formCode: 'Form 18', applicantTier: 'NATURAL_PERSON_OR_EDU', amountInr: 4000, label: 'Request for examination (e-filed, concession group)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'UNVERIFIED', notes: 'Verify against latest First Schedule.' },
    { id: 'fee-pat-f18-other', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', formCode: 'Form 18', applicantTier: 'OTHER', amountInr: 20000, label: 'Request for examination (e-filed, others)', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'UNVERIFIED', notes: 'Verify against latest First Schedule.' },
    { id: 'fee-pat-nofee', instituteId: SEED_INSTITUTE_ID, createdAt: now, updatedAt: now, createdBy: 'system', filingType: 'PATENT', formCode: 'Forms 2, 3, 5, 26, 28', applicantTier: 'NO_FEE', amountInr: 0, label: 'Specification, statement, inventorship, authorization, small-entity/edu', sourceUrl: 'https://ipindia.gov.in', lastVerifiedOn: '2026-11-19', verificationStatus: 'UNVERIFIED', notes: 'Verify against latest First Schedule.' },
  ];
  for (const f of feeRules) await repos.feeRules.insert(f);

  // 7. Rubric Config (1 Sep – 31 Aug, 4 quarters, 4 categories)
  const rubric: RubricConfig = {
    id: 'rubric-2026-27',
    instituteId: SEED_INSTITUTE_ID,
    createdAt: now,
    updatedAt: now,
    createdBy: 'u-convener',
    cycle: '2026-27',
    active: true,
    yearStart: '2026-09-01',
    yearEnd: '2027-08-31',
    quarters: [
      { name: 'Q1', start: '2026-09-01', end: '2026-11-30' },
      { name: 'Q2', start: '2026-12-01', end: '2027-02-28' },
      { name: 'Q3', start: '2027-03-01', end: '2027-05-31' },
      { name: 'Q4', start: '2027-06-01', end: '2027-08-31' },
    ],
    categories: [
      { code: 'IIC_CALENDAR', label: 'IIC Calendar Activities', weightPct: 40 },
      { code: 'MIC_DRIVEN', label: 'MIC-Driven Activities', weightPct: 25 },
      { code: 'CELEBRATION', label: 'Celebration Activities', weightPct: 15 },
      { code: 'SELF_DRIVEN', label: 'Self-Driven Activities', weightPct: 20 },
    ],
    notes: 'Weights are editable configuration; official IIC 9.0 rubric unverified as of 19 Nov 2026.',
  };
  await repos.rubricConfigs.insert(rubric);

  // 8. Seed 12 Projects across all 3 departments, statuses, visibilities, IP Hold, and stalled states
  const oldIso = new Date(clock().getTime() - 45 * 86_400_000).toISOString();
  const projectDefs: Array<{
    id: string; code: string; title: string; abstract: string; dept: string; theme: string;
    status: Project['status']; visibility: Project['visibility']; ipHold: boolean;
    owner: string; mentor: string; members?: string[]; stalled?: boolean; sdgs: string[]; tags: string[];
  }> = [
    { id: 'proj-braille', code: 'IIC-2026-PAT-042', title: 'Low-Cost Braille Refreshable Pad', abstract: 'Piezoelectric tactile matrix module for regional language STEM textbooks with optical stroke calibration.', dept: 'dept-cse', theme: 'theme-assistive', status: 'PROTOTYPE', visibility: 'PRIVATE', ipHold: true, owner: 'u-aarav', mentor: 'u-kavita', members: ['u-ananya'], sdgs: ['SDG 4', 'SDG 10'], tags: ['Hardware', 'Accessibility', 'Piezo'] },
    { id: 'proj-dryer', code: 'IIC-2026-PAT-019', title: 'Solar-Powered Millet Dryer', abstract: 'Thermal phase-change dryer retaining airflow above 52°C overnight for smallholder millet harvests.', dept: 'dept-mech', theme: 'theme-agri', status: 'PROTOTYPE', visibility: 'PRIVATE', ipHold: true, owner: 'u-rohan', mentor: 'u-meera', members: ['u-minor'], sdgs: ['SDG 2', 'SDG 7'], tags: ['Solar', 'AgriTech'] },
    { id: 'proj-drip', code: 'IIC-2026-COP-011', title: 'Smart Drip Irrigation for Smallholder Farms', abstract: 'Solar soil-capacitance node and latching valve controller reducing campus polyhouse water draw by 40%.', dept: 'dept-mech', theme: 'theme-agri', status: 'COMPLETED', visibility: 'PUBLIC_SHOWCASE', ipHold: false, owner: 'u-rohan', mentor: 'u-meera', members: ['u-ananya', 'u-minor'], sdgs: ['SDG 6', 'SDG 13'], tags: ['IoT', 'Solar', 'Water'] },
    { id: 'proj-kaveri', code: 'IIC-2026-COP-008', title: 'Kaveri Water Turbidity Logger', abstract: 'Low-power optical turbidity and pH telemetry box validated across campus runoff channels.', dept: 'dept-ece', theme: 'theme-health', status: 'COMPLETED', visibility: 'PUBLIC_SHOWCASE', ipHold: false, owner: 'u-ananya', mentor: 'u-kavita', sdgs: ['SDG 6'], tags: ['Sensors', 'Telemetry'] },
    { id: 'proj-speech', code: 'IIC-2026-PRJ-005', title: 'Marathi Dysarthria Speech Aid', abstract: 'Edge-deployed phoneme normalizer for classroom speech assistance.', dept: 'dept-cse', theme: 'theme-assistive', status: 'BUILDING', visibility: 'PRIVATE', ipHold: true, owner: 'u-aarav', mentor: 'u-kavita', sdgs: ['SDG 4', 'SDG 3'], tags: ['Audio', 'Edge ML'] },
    { id: 'proj-ecg', code: 'IIC-2026-PRJ-006', title: 'Solar Triage ECG Patch', abstract: 'Wearable single-lead ECG patch for rural PHC screening camps.', dept: 'dept-ece', theme: 'theme-health', status: 'PROTOTYPE', visibility: 'PRIVATE', ipHold: true, owner: 'u-priya', mentor: 'u-kavita', sdgs: ['SDG 3'], tags: ['Biomedical', 'BLE'] },
    { id: 'proj-compost', code: 'IIC-2026-PRJ-007', title: 'Automated Hostel Composter Drum', abstract: 'Sensor-controlled aeration drum cutting organic waste volume by 65%.', dept: 'dept-mech', theme: 'theme-clean', status: 'BUILDING', visibility: 'INSTITUTE', ipHold: false, owner: 'u-rohan', mentor: 'u-meera', stalled: true, sdgs: ['SDG 12'], tags: ['Compost', 'Mechatronics'] },
    { id: 'proj-sign', code: 'IIC-2026-PRJ-008', title: 'ISL Glove Gesture Translator', abstract: 'Flex-sensor wearable mapping Indian Sign Language phrases to regional speech.', dept: 'dept-cse', theme: 'theme-assistive', status: 'IDEA', visibility: 'PRIVATE', ipHold: false, owner: 'u-aarav', mentor: 'u-kavita', stalled: true, sdgs: ['SDG 10'], tags: ['Wearable', 'ISL'] },
    { id: 'proj-grain', code: 'IIC-2026-PRJ-009', title: 'Acoustic Grain Moisture Probe', abstract: 'Non-destructive acoustic attenuation estimator for stored pulses.', dept: 'dept-ece', theme: 'theme-agri', status: 'BUILDING', visibility: 'INSTITUTE', ipHold: false, owner: 'u-ananya', mentor: 'u-kavita', sdgs: ['SDG 2'], tags: ['Acoustics', 'AgriTech'] },
    { id: 'proj-bms', code: 'IIC-2026-PRJ-010', title: 'Second-Life EV Pack BMS', abstract: 'Cell-balancing battery management board for repurposed campus rickshaw cells.', dept: 'dept-ece', theme: 'theme-clean', status: 'PROTOTYPE', visibility: 'PRIVATE', ipHold: true, owner: 'u-priya', mentor: 'u-kavita', sdgs: ['SDG 7', 'SDG 12'], tags: ['Battery', 'Power'] },
    { id: 'proj-stove', code: 'IIC-2026-PRJ-011', title: 'Pellet Biomass Micro-Stove', abstract: 'Forced-draft agricultural pellet stove reducing indoor particulate emissions.', dept: 'dept-mech', theme: 'theme-clean', status: 'IDEA', visibility: 'PRIVATE', ipHold: false, owner: 'u-rohan', mentor: 'u-meera', sdgs: ['SDG 7', 'SDG 3'], tags: ['Thermal', 'CleanTech'] },
    { id: 'proj-route', code: 'IIC-2026-PRJ-012', title: 'Campus Shuttle Demand Router', abstract: 'Stop-level occupancy counter optimizing electric shuttle loop intervals.', dept: 'dept-cse', theme: 'theme-clean', status: 'COMPLETED', visibility: 'INSTITUTE', ipHold: false, owner: 'u-aarav', mentor: 'u-kavita', sdgs: ['SDG 11'], tags: ['Transit', 'Optimization'] },
  ];

  for (const def of projectDefs) {
    const project: Project = {
      id: def.id,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: def.stalled ? oldIso : now,
      updatedAt: def.stalled ? oldIso : now,
      createdBy: def.owner,
      code: def.code,
      title: def.title,
      abstract: def.abstract,
      domain: def.tags[0] ?? 'Engineering',
      themeId: def.theme,
      sdgTags: def.sdgs,
      techTags: def.tags,
      departmentId: def.dept,
      academicYear: '2026-27',
      status: def.status,
      visibility: def.ipHold ? 'PRIVATE' : def.visibility,
      ipHold: def.ipHold,
      ipHoldReleasedAt: def.id === 'proj-drip' ? now : null,
      ipHoldReleaseNumber: def.id === 'proj-drip' ? 'SW-2026-88412' : null,
      gitUrl: def.id === 'proj-braille' ? 'https://github.com/campus-lab/braille-private-repo' : null,
      gitVisibility: def.id === 'proj-braille' ? 'PRIVATE' : 'UNKNOWN',
      archived: false,
      archivedAt: null,
      lastActivityAt: def.stalled ? oldIso : now,
      stalled: Boolean(def.stalled),
      showcaseSnapshot:
        def.visibility === 'PUBLIC_SHOWCASE' && !def.ipHold
          ? {
              approvedAt: now,
              approvedBy: 'u-convener',
              title: def.title,
              abstract: def.abstract,
              themeId: def.theme,
              themeName: themes.find((t) => t.id === def.theme)?.name ?? 'Innovation',
              departmentName: departments.find((d) => d.id === def.dept)?.name ?? def.dept,
              tags: [...def.sdgs, ...def.tags],
              approvedImages: [],
              teamDisplay: [
                { userId: def.owner, name: users.find((u) => u.id === def.owner)?.name ?? def.owner, role: 'OWNER', redactedMinor: false, photoAllowed: true },
                ...(def.members ?? []).map((mid) => {
                  const u = users.find((x) => x.id === mid);
                  const isMinor = u?.dobBand === 'UNDER_18';
                  return {
                    userId: mid,
                    name: isMinor ? 'Team Member (Under 18)' : u?.name ?? mid,
                    role: 'CONTRIBUTOR' as const,
                    redactedMinor: Boolean(isMinor),
                    photoAllowed: !isMinor,
                  };
                }),
              ],
            }
          : null,
      deletedAt: null,
    };
    await repos.projects.insert(project);

    await repos.projectMembers.insert({
      id: `pm-${def.id}-owner`,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: def.owner,
      projectId: def.id,
      userId: def.owner,
      projectRole: 'OWNER',
      isExternal: false,
      ownerApproved: true,
      mentorApproved: true,
      active: true,
      removedAt: null,
    });
    await repos.projectMembers.insert({
      id: `pm-${def.id}-mentor`,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: def.owner,
      projectId: def.id,
      userId: def.mentor,
      projectRole: 'MENTOR',
      isExternal: false,
      ownerApproved: true,
      mentorApproved: true,
      active: true,
      removedAt: null,
    });
    for (const mid of def.members ?? []) {
      await repos.projectMembers.insert({
        id: `pm-${def.id}-${mid}`,
        instituteId: SEED_INSTITUTE_ID,
        createdAt: now,
        updatedAt: now,
        createdBy: def.owner,
        projectId: def.id,
        userId: mid,
        projectRole: 'CONTRIBUTOR',
        isExternal: false,
        ownerApproved: true,
        mentorApproved: true,
        active: true,
        removedAt: null,
      });
    }
  }

  // 9. IPR Requests across EVERY stage for both Patent and Copyright tracks
  const baseIdea = (type: IprRequest['type'], title: string, isSw = false) => ({
    type,
    title,
    problem: 'High cost and power loss in conventional campus/rural alternatives.',
    existingSolutions: 'Commercial units rely on continuous high-voltage coils or manual timers.',
    whatIsNew: 'Mechanically bistable latch with optical home calibration.',
    howItWorks: 'Single 4 ms pulse shifts actuator state; optical sensor verifies zero drift.',
    developmentStage: 'PROTOTYPE' as const,
    fundingOrSponsor: 'College IIC Lab Seed Grant',
    ownershipDeclaration: 'Invented using campus FabLab facilities; consent signed.',
    collegeResourcesUsed: 'FabLab CNC, soldering bench, oscilloscope',
    facultyGuideId: 'u-kavita',
    applicantTypeRequest: 'INSTITUTE' as const,
    priorPublicDisclosures: [],
    hasPriorDisclosure: false,
    isSoftwareRelated: isSw,
    softwareTechnicalProblem: isSw ? 'Sub-second speech phoneme alignment on constrained MCU.' : undefined,
    softwareTechnicalEffect: isSw ? 'Reduces audio buffer latency from 180 ms to 28 ms.' : undefined,
  });

  const iprDefs: Array<{
    id: string; code: string; projectId: string; dept: string; theme: string;
    type: IprRequest['type']; stage: IprRequest['stage']; expertId: string | null;
    officialNumber?: string; filedOn?: string; isSw?: boolean;
  }> = [
    { id: 'ipr-pat-idea', code: 'IIC-2026-PAT-101', projectId: 'proj-speech', dept: 'dept-cse', theme: 'theme-assistive', type: 'PATENT', stage: 'DRAFT_IDEA', expertId: null, isSw: true },
    { id: 'ipr-pat-d1', code: 'IIC-2026-PAT-042', projectId: 'proj-braille', dept: 'dept-cse', theme: 'theme-assistive', type: 'PATENT', stage: 'DRAFT1_SUBMITTED', expertId: 'u-expert' },
    { id: 'ipr-pat-d2', code: 'IIC-2026-PAT-019', projectId: 'proj-dryer', dept: 'dept-mech', theme: 'theme-agri', type: 'PATENT', stage: 'DRAFT2_SUBMITTED', expertId: 'u-expert' },
    { id: 'ipr-pat-ready', code: 'IIC-2026-PAT-104', projectId: 'proj-ecg', dept: 'dept-ece', theme: 'theme-health', type: 'PATENT', stage: 'FILING_READY', expertId: 'u-expert' },
    { id: 'ipr-pat-filed', code: 'IIC-2026-PAT-105', projectId: 'proj-bms', dept: 'dept-ece', theme: 'theme-clean', type: 'PATENT', stage: 'FILED', expertId: 'u-expert', officialNumber: '202621044512', filedOn: '2026-10-15' },
    { id: 'ipr-cop-filed', code: 'IIC-2026-COP-011', projectId: 'proj-drip', dept: 'dept-mech', theme: 'theme-agri', type: 'COPYRIGHT', stage: 'FILED', expertId: 'u-expert', officialNumber: 'SW-2026-88412', filedOn: '2026-11-28', isSw: true },
    { id: 'ipr-cop-closed', code: 'IIC-2026-COP-008', projectId: 'proj-kaveri', dept: 'dept-ece', theme: 'theme-health', type: 'COPYRIGHT', stage: 'CLOSED', expertId: 'u-expert', officialNumber: 'L-2026-99104', filedOn: '2026-09-10', isSw: true },
  ];

  for (const d of iprDefs) {
    const project = await repos.projects.getById(d.projectId);
    const req: IprRequest = {
      id: d.id,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: project?.createdBy ?? 'u-aarav',
      code: d.code,
      projectId: d.projectId,
      departmentId: d.dept,
      themeId: d.theme,
      type: d.type,
      triageOutcome: d.stage === 'DRAFT_IDEA' ? null : d.type,
      stage: d.stage,
      status: d.stage === 'CLOSED' ? 'CLOSED' : 'OPEN',
      applicantType: 'INSTITUTE',
      templateVersionId: d.type === 'PATENT' ? 'tpl-pat-d1-v1' : 'tpl-cop-d1-v1',
      expertId: d.expertId,
      officialNumber: d.officialNumber ?? null,
      filedOn: d.filedOn ?? null,
      postFilingStatus: d.stage === 'CLOSED' ? 'REGISTERED' : d.stage === 'FILED' ? 'FILED' : null,
      holdReason: null,
      ideaForm: baseIdea(d.type, project?.title ?? d.code, d.isSw),
      disclosureFlagged: false,
      priorArt:
        d.stage === 'DRAFT2_SUBMITTED' || d.stage === 'FILING_READY' || d.stage === 'FILED'
          ? {
              queries: ['bistable piezoelectric braille latch', 'solar phase change millet dryer'],
              sourcesSearched: ['InPASS', 'Google Patents', 'Espacenet'],
              searchedOn: '2026-11-15',
              findings: 'No prior art combines optical-home calibration with split-collar bistable pins.',
              externalLinks: ['https://iprsearch.ipindia.gov.in'],
            }
          : null,
      draft2ExpertApproved: d.stage === 'FILING_READY' || d.stage === 'FILED' || d.stage === 'CLOSED',
      draft2CoordinatorApproved: d.stage === 'FILING_READY' || d.stage === 'FILED' || d.stage === 'CLOSED',
      dossierHash: d.stage === 'FILING_READY' ? await sha256String(`dossier:${d.code}`) : null,
      dossierGeneratedAt: d.stage === 'FILING_READY' ? now : null,
      dossierHtml: null,
    };
    await repos.iprRequests.insert(req);

    // Explicit grant for assigned IP expert
    if (d.expertId) {
      await repos.grants.insert({
        id: `grant-${d.id}-expert`,
        instituteId: SEED_INSTITUTE_ID,
        createdAt: now,
        updatedAt: now,
        createdBy: 'u-ipr-coord',
        granteeId: d.expertId,
        resourceType: 'IPR_REQUEST',
        resourceId: d.id,
        permission: 'ipr.review',
        expiresAt: addCalendarOffset(todayIst, 60, 'DAYS') + 'T23:59:59.000Z',
        grantedBy: 'u-ipr-coord',
        reason: `Assigned IP expert reviewer for ${d.code}`,
        isBreakGlass: false,
      });
    }

    // Seed inventor confirmation records
    const ownerId = project?.createdBy ?? 'u-aarav';
    await repos.iprInventors.insert({
      id: `inv-${d.id}-owner`,
      instituteId: SEED_INSTITUTE_ID,
      createdAt: now,
      updatedAt: now,
      createdBy: ownerId,
      requestId: d.id,
      userId: ownerId,
      externalName: null,
      externalEmail: null,
      contribution: 'Lead inventor / author (60%)',
      confirmedAt: d.stage === 'FILING_READY' || d.stage === 'FILED' || d.stage === 'CLOSED' ? now : null,
      confirmedHash: d.stage === 'FILING_READY' || d.stage === 'FILED' || d.stage === 'CLOSED' ? await sha256String(`conf:${d.id}`) : null,
      signatureMethod: 'IN_APP_HASH',
    });

    // Seed sample immutable draft versions on Braille Pad so side-by-side diff works out-of-box
    if (d.id === 'ipr-pat-d1') {
      const content1 = {
        title: 'Low-Cost Refreshable Piezoelectric Tactile Braille Display Module',
        field: 'Assistive tactile output hardware for regional STEM notation.',
        background: 'Conventional displays need continuous high-voltage bias exceeding 400 mW.',
        summary: 'Uses piezoelectric stack (12) and bistable pins (14) to reduce holding power.',
        detailed_description: 'Referring to Fig. 1, actuator stack (12) mounts below matrix (14).',
        drawings_brief: 'Fig. 1 shows isometric cutaway of module (10).',
        figures: 'Fig. 1 uploaded',
        claims: '1. A tactile module (10) comprising a piezoelectric stack (12) and bistable pins (14).',
      };
      await repos.iprDrafts.insert({
        id: 'draft-braille-d1-v1',
        instituteId: SEED_INSTITUTE_ID,
        createdAt: now,
        updatedAt: now,
        createdBy: 'u-aarav',
        requestId: d.id,
        projectId: d.projectId,
        draftNo: 1,
        versionNo: 1,
        templateVersionId: 'tpl-pat-d1-v1',
        contentJson: content1,
        figures: [{ figureNo: 1, fileId: 'fig-1', caption: 'Isometric cutaway', sha256: await sha256String('fig1') }],
        contentHash: await sha256String(JSON.stringify(content1)),
        submittedAt: now,
        locked: true,
        optimisticVersion: 1,
        lastValidation: null,
      });
    }
  }

  // 10. Pending Approvals Queue
  await repos.approvals.insert({
    id: 'app-showcase-1',
    instituteId: SEED_INSTITUTE_ID,
    createdAt: now,
    updatedAt: now,
    createdBy: 'u-aarav',
    type: 'SHOWCASE',
    subjectId: 'proj-route',
    projectId: 'proj-route',
    departmentId: 'dept-cse',
    themeId: 'theme-clean',
    title: 'Public showcase request: Campus Shuttle Demand Router',
    description: 'Publish allow-listed project summary after pilot completion.',
    requestedBy: 'u-aarav',
    approverRole: 'INNOVATION_HEAD',
    status: 'PENDING',
    comment: null,
    decidedBy: null,
    decidedAt: null,
    payload: { projectId: 'proj-route', targetVisibility: 'PUBLIC_SHOWCASE' },
  });
  await repos.approvals.insert({
    id: 'app-ip-release-1',
    instituteId: SEED_INSTITUTE_ID,
    createdAt: now,
    updatedAt: now,
    createdBy: 'u-priya',
    type: 'IP_RELEASE',
    subjectId: 'proj-bms',
    projectId: 'proj-bms',
    departmentId: 'dept-ece',
    themeId: 'theme-clean',
    title: 'IP Hold release: Second-Life EV Pack BMS',
    description: 'Official provisional number 202621044512 filed; request hold release.',
    requestedBy: 'u-priya',
    approverRole: 'IPR_COORDINATOR',
    status: 'PENDING',
    comment: null,
    decidedBy: null,
    decidedAt: null,
    payload: { projectId: 'proj-bms', officialNumber: '202621044512' },
  });

  // 11. Sample verifiable SHA-256 audit chain
  await audit.record({
    instituteId: SEED_INSTITUTE_ID,
    actorId: 'u-super',
    actorName: 'Karan Malhotra',
    actorRole: 'SUPER_ADMIN',
    action: 'INITIALIZED_INSTITUTE_SEED',
    recordType: 'INSTITUTE',
    recordId: SEED_INSTITUTE_ID,
    ip: '127.0.0.1',
    after: { departments: 3, themes: 4, projects: 12 },
  });
  await audit.record({
    instituteId: SEED_INSTITUTE_ID,
    actorId: 'u-aarav',
    actorName: 'Aarav Mehta',
    actorRole: 'STUDENT_OWNER',
    action: 'STARTED_IPR_REQUEST_AND_IP_HOLD',
    recordType: 'IPR_REQUEST',
    recordId: 'ipr-pat-d1',
    ip: '10.14.2.19',
    after: { projectId: 'proj-braille', departmentId: 'dept-cse', ipHold: true, visibility: 'PRIVATE' },
  });
  await audit.record({
    instituteId: SEED_INSTITUTE_ID,
    actorId: 'u-ipr-coord',
    actorName: 'Dr. Neha Verma',
    actorRole: 'IPR_COORDINATOR',
    action: 'ASSIGNED_EXPERT_GRANT',
    recordType: 'GRANT',
    recordId: 'grant-ipr-pat-d1-expert',
    ip: '10.14.1.8',
    after: { granteeId: 'u-expert', requestId: 'ipr-pat-d1', permission: 'ipr.review' },
  });
}
