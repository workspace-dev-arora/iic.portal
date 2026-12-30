# Security Incident & Breach Notification Runbook

> **Status**: Template — assign a named Incident Response Owner and verify statutory wording with college legal counsel prior to production launch.

## Named Roles (Fill Before Launch)
- **Incident Response Lead**: `[Assign Name, Role, Phone, Email]`
- **Data Protection / Grievance Officer (DPDP)**: `[Assign Name, Email]`
- **IIC Convener / Escalation Contact**: `[Assign Name, Email]`
- **College IT / Cloud Administrator**: `[Assign Name, Email]`

## 1. Containment & Triage (0–2 Hours)
1. Acknowledge the alert (e.g., broken `audit_chain_verify`, unexpected `SECURITY_BREAK_GLASS` grant, infected upload bypass, or unauthorized disclosure of an IP-held draft).
2. Preserve evidence immediately: export scoped audit logs (`GET /api/v1/audit/export`) and verify SHA-256 chain status (`GET /api/v1/audit/verify`). Do **not** alter or drop audit rows.
3. Contain impact: revoke affected sessions (`POST /api/v1/auth/logout`), revoke role assignments or grants (`DELETE /api/v1/admin/role-assignments/:id`), and confirm IP-held projects remain `PRIVATE`.
4. Confirm whether server clocks are synced to NIC/NPL NTP sources and retain rolling logs for at least 365 days (exceeding CERT-In's 180-day minimum).

## 2. CERT-In Reporting (Within 6 Hours)
Under CERT-In April 2022 Directions, mandatory cyber incidents must be reported **within 6 hours** of noticing or being brought to notice.
- **Channel**: `[Insert official CERT-In incident reporting email/portal]`
- **Required fields**:
  - Reporting entity name & point of contact
  - Incident detection timestamp (UTC + IST)
  - Type of incident & affected systems/components
  - Root-cause summary (redacting student personal data and unpublished invention drafts)
  - Containment and remediation actions taken

## 3. DPDP Rules 2025 Notification ("Without Delay" + Detailed Notice Within 72 Hours)
For any personal data breach affecting users' records:
1. Send an initial notice to the **Data Protection Board of India** and affected Data Principals **without delay**.
2. Deliver the **detailed follow-up report within 72 hours**, using the template below.

### 72-Hour Notice Template
```text
Subject: [DPDP Personal Data Breach Notification] — [Institute Name] — [Incident ID]

1. Nature and Extent of Breach:
   - Description: [What occurred]
   - Date/Time Detected (IST): [Timestamp]
   - Categories of Personal Data Affected: [e.g., names, institutional emails, age-band flags — confirm NO full DOBs stored]
   - Number of Affected Data Principals: [Count, noting if any UNDER_18 users are affected]

2. Likely Consequences & IP Confidentiality Impact:
   - [Assess whether any IP-held project metadata or draft content was accessed]

3. Containment & Remedial Measures Taken:
   - [Actions completed and timeline for remaining fixes]

4. Protective Steps Recommended for Affected Users:
   - [e.g., review account activity, rotate institutional SSO MFA credentials]

5. Contact Details for Queries / Grievances:
   - [Name, Designation, Email, Phone — Grievance Officer]
```

## 4. Post-Incident Review (Within 7 Days)
- Conduct a blameless post-mortem documenting root cause, detection latency, and policy/test updates.
- Add a regression test under `src/core/__tests__/` covering the failure mode.
