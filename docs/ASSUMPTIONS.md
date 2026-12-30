# Assumptions — IIC Innovation and IPR Portal

This document records the safe, reversible defaults chosen during Phase 1 implementation so the portal runs end-to-end while institutional decisions remain pending.

1. **Single-Institute Default with Multi-Tenant Keys**: Every record carries `instituteId` (seeded as `inst-iic-demo` for Sahyadri Institute of Engineering & Innovation) so another college can be added without a schema rewrite.
2. **Persistence Adapter Mode**: `IN_MEMORY` seeded adapter is active by default (`ADAPTER_MODE=IN_MEMORY`). A complete Firebase/Firestore/Cloud Storage adapter (`src/core/repositories/firebaseAdapter.ts`) is wired behind the same repository interfaces and selected via `ADAPTER_MODE=FIREBASE` once live credentials are supplied.
3. **Institutional SSO & MFA**: Domain restriction defaults to `@college.ac.in`. Privileged roles (`SUPER_ADMIN`, `IPR_COORDINATOR`, `IP_EXPERT`) require an `mfaClaim` during normal SSO sign-in. Dev role switching is explicitly permitted only when `NODE_ENV !== 'production'`.
4. **Session Token Handling**: The browser API client holds Bearer session tokens strictly in JavaScript memory (never `localStorage` or `sessionStorage`). Sessions expire after 8 hours.
5. **External Integrations Stubbed Behind Ports**:
   - **Malware scanning** (`MockVirusScanner`): detects the EICAR test string and quarantines infected files; swap with ClamAV or a cloud scanning service in production.
   - **Email delivery** (`ConsoleEmailProvider`): writes queued notifications to structured console output without draft content; swap with SMTP/SES/Zoho in production.
   - **Git repository visibility** (`MockGitVisibilityChecker`): checks repository visibility flags by URL convention (never reads code); swap with GitHub/GitLab API in production.
6. **Evidence Record Disclaimer**: SHA-256 hashes and server UTC timestamps are framed strictly as internal tamper-evident integrity records — never as legal proof of invention, inventorship, or priority.
7. **Fee, Deadline, and Format Rules as Data**: Starter Indian Patent (Form 2) and Copyright (Form XIV) templates and researched fee/deadline entries from 19 Nov 2026 are stored as editable records flagged `UNVERIFIED`, `CONFLICTING`, `LAW_FIRM_SOURCE`, or `OFFICIAL_FAQ`. Rules older than 183 days display a staleness warning.
8. **DPDP Age Band & Minor Consent**: Only age bands (`UNDER_18` / `18_PLUS`) are stored — never full dates of birth. Public Showcase snapshots suppress names and photos of `UNDER_18` members until an active `GUARDIAN_CONSENT` record exists.
9. **Stalled Project & Retention Defaults**: Default stalled-project threshold is 30 inactive days; evidence exports expire after 30 days; audit logs enforce a minimum 365-day retention policy; DPDP data principal requests carry a 90-day response clock.
10. **IST Calendar Date Math**: Timestamps are stored in UTC ISO 8601; statutory deadlines and IIC cycle dates (1 Sep – 31 Aug) use IST calendar-date helpers with month-end safety.
11. **Starter Localization**: UI copy and core disclaimers are centralized in `src/core/locale/en.ts` so Hindi or regional languages can be added without refactoring components.
