// OpenAPI 3.0.3 Specification generated from the /api/v1 contract.

export function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'IIC Innovation and IPR Portal API',
      version: '1.0.0',
      description:
        'Versioned REST API contract mirroring the framework-free core services. Every mutating endpoint enforces policy, audit logging, and Idempotency-Key replay protection.',
    },
    servers: [{ url: '/api/v1', description: 'Local / Cloud Run Express Server' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'SessionToken' },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['code', 'message', 'requestId'],
          properties: {
            code: { type: 'string' },
            message: { type: 'string' },
            details: {},
            requestId: { type: 'string' },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/health': { get: { summary: 'Health & readiness probe', responses: { '200': { description: 'OK' } } } },
      '/openapi.json': { get: { summary: 'OpenAPI 3.0.3 specification', responses: { '200': { description: 'JSON spec' } } } },
      '/auth/login': { post: { summary: 'Institutional SSO login / dev role switch', responses: { '200': { description: 'Session created' } } } },
      '/auth/callback': { get: { summary: 'OIDC callback handler placeholder', responses: { '200': { description: 'Callback ok' } } } },
      '/auth/logout': { post: { summary: 'Invalidate active session', responses: { '200': { description: 'Logged out' } } } },
      '/auth/me': { get: { summary: 'Current user with active roles, scopes, and grants', responses: { '200': { description: 'Actor context' } } } },
      '/projects': {
        get: { summary: 'List scoped projects with full-text & facet filters', responses: { '200': { description: 'Paginated projects' } } },
        post: { summary: 'Create project (defaults to PRIVATE)', responses: { '201': { description: 'Created' } } },
      },
      '/projects/{id}': {
        get: { summary: 'Get project (returns 404 when out of scope)', responses: { '200': { description: 'Project' }, '404': { description: 'Not found' } } },
        patch: { summary: 'Update project metadata', responses: { '200': { description: 'Updated' } } },
      },
      '/projects/{id}/archive': { post: { summary: 'Archive project (read-only)', responses: { '200': { description: 'Archived' } } } },
      '/projects/{id}/members': { post: { summary: 'Add member (external needs owner+mentor approval)', responses: { '201': { description: 'Member added' } } } },
      '/projects/{id}/visibility-requests': { post: { summary: 'Change visibility via single IP Hold–enforced service', responses: { '200': { description: 'Updated or queued' } } } },
      '/projects/{id}/git-link': { post: { summary: 'Link external Git URL and check public/private visibility', responses: { '200': { description: 'Linked with optional IP Hold warning' } } } },
      '/projects/{id}/yukti-export': { get: { summary: 'Export standard project fields (JSON + CSV)', responses: { '200': { description: 'Export ready' } } } },
      '/showcase': { get: { summary: 'Public showcase allow-listed snapshots (no auth)', security: [], responses: { '200': { description: 'Snapshots' } } } },
      '/files/upload': { post: { summary: 'Upload immutable file version (magic-byte, SHA-256, AV scan)', responses: { '201': { description: 'Uploaded' } } } },
      '/files/{fileId}/restore': { post: { summary: 'Restore older version as new immutable version', responses: { '201': { description: 'Restored' } } } },
      '/files/versions/{versionId}/download': { get: { summary: 'Short-lived signed download URL with watermark metadata for held drafts', responses: { '200': { description: 'Signed URL' } } } },
      '/comments': { post: { summary: 'Add polymorphic comment or mention', responses: { '201': { description: 'Comment created' } } } },
      '/ipr-requests': {
        get: { summary: 'Scoped IPR pipeline (draft content redacted without grant)', responses: { '200': { description: 'List' } } },
        post: { summary: 'Start IPR request (forces ipHold=true & PRIVATE atomically)', responses: { '201': { description: 'Created' } } },
      },
      '/ipr-requests/{id}': { get: { summary: 'Get IPR request (audited draft read if granted)', responses: { '200': { description: 'IPR request' } } } },
      '/ipr-requests/{id}/drafts/{draftNo}': {
        get: { summary: 'Get or create working draft', responses: { '200': { description: 'Draft' } } },
        put: { summary: 'Save draft content (optimistic lock)', responses: { '200': { description: 'Saved' } } },
      },
      '/ipr-requests/{id}/drafts/{draftId}/validate': { post: { summary: 'Run all template validators', responses: { '200': { description: 'Validation result' } } } },
      '/ipr-requests/{id}/drafts/compare': { get: { summary: 'Structural section-level diff between draft versions', responses: { '200': { description: 'Diff array' } } } },
      '/ipr-requests/{id}/transitions': { post: { summary: 'Named state machine transition (Idempotency-Key supported)', responses: { '200': { description: 'Transitioned' } } } },
      '/ipr-requests/{id}/inventors/{inventorId}/confirm': { post: { summary: 'Confirm final draft with timestamp & hash', responses: { '200': { description: 'Confirmed' } } } },
      '/ipr-requests/{id}/deadlines': { get: { summary: 'Computed IST deadlines & fee tiers with staleness warnings', responses: { '200': { description: 'Deadlines & fees' } } } },
      '/ipr-requests/{id}/release-hold': { post: { summary: 'Release IP Hold (IPR Coordinator + official number)', responses: { '200': { description: 'Released' } } } },
      '/templates': {
        get: { summary: 'List template versions', responses: { '200': { description: 'Templates' } } },
        post: { summary: 'Create new draft template version', responses: { '201': { description: 'Created' } } },
      },
      '/templates/{id}/publish': { post: { summary: 'Publish immutable template version', responses: { '200': { description: 'Published' } } } },
      '/approvals': { get: { summary: 'List approval queue items', responses: { '200': { description: 'Approvals' } } } },
      '/approvals/{id}/decision': { post: { summary: 'Approve or reject via originating service', responses: { '200': { description: 'Decided' } } } },
      '/dashboards': { get: { summary: '60s per-scope cached dashboard metrics (totals only for hidden rows)', responses: { '200': { description: 'Metrics' } } } },
      '/exports/evidence-pack': { post: { summary: 'Generate matching PDF HTML + CSV evidence pack (30-day expiry)', responses: { '201': { description: 'Export created' } } } },
      '/admin/users': { get: { summary: 'List users (admin)', responses: { '200': { description: 'Users' } } } },
      '/admin/users/import-preview': { post: { summary: 'Validate CSV user import rows', responses: { '200': { description: 'Preview rows' } } } },
      '/admin/users/import': { post: { summary: 'Apply validated CSV user import', responses: { '201': { description: 'Imported' } } } },
      '/admin/role-assignments': {
        get: { summary: 'List role/scope assignments', responses: { '200': { description: 'Assignments' } } },
        post: { summary: 'Assign time-bounded role scope', responses: { '201': { description: 'Assigned' } } },
      },
      '/admin/grants/break-glass': { post: { summary: 'Create audited break-glass grant & notify Convener', responses: { '201': { description: 'Grant created' } } } },
      '/admin/rubrics': {
        get: { summary: 'List IIC rubric configs', responses: { '200': { description: 'Rubrics' } } },
        post: { summary: 'Create new IIC cycle rubric', responses: { '201': { description: 'Created' } } },
      },
      '/admin/jobs/{jobName}/run': { post: { summary: 'Trigger named background job', responses: { '200': { description: 'Job run result' } } } },
      '/audit': { get: { summary: 'Search hash-chained audit events', responses: { '200': { description: 'Events' } } } },
      '/audit/verify': { get: { summary: 'Verify full SHA-256 chain integrity', responses: { '200': { description: 'Verification result' } } } },
      '/audit/export': { get: { summary: 'Export scoped audit CSV (max 50,000 rows)', responses: { '200': { description: 'CSV' } } } },
      '/consents': {
        get: { summary: 'List own consent records', responses: { '200': { description: 'Consents' } } },
        post: { summary: 'Record DPDP consent', responses: { '201': { description: 'Created' } } },
      },
      '/consents/{id}/withdraw': { post: { summary: 'Withdraw consent', responses: { '200': { description: 'Withdrawn' } } } },
      '/dpdp/requests': { post: { summary: 'Submit access/correction/erasure request (90-day clock)', responses: { '201': { description: 'Created' } } } },
    },
  };
}
