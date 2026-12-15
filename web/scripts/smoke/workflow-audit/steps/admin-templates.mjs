import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Templates is the one admin module with no write path at all.
 *
 * The mail templates are compiled into the Go mailer, so the admin API exposes
 * reads and a server-rendered preview only. This is the inverse of every other
 * module here: a POST must be refused with 405 AND must write no audit row,
 * because a rejected write that still logs provenance would make the audit
 * trail describe changes that never happened.
 */
export const step = {
  id: 'admin-templates',
  label: 'admin Templates read-only contract',
  needs: ['identities'],
  async run(ctx) {
    await verifyTemplatesReadOnly(ctx);
    return 'compiled mail registry and server-rendered preview';
  },
};

async function verifyTemplatesReadOnly({ apiRequest, mutationRequestId, nonce, requireNoAudit }) {
  const registry = await apiRequest('admin', '/api/admin/templates');
  const templates = listField(registry.body, 'templates');
  const messages = listField(registry.body, 'messages');
  if (!templates.length || !messages.length) throw new Error('compiled mail registry is empty');
  const preview = await apiRequest(
    'admin',
    `/api/admin/templates/preview?kind=template&id=${encodeURIComponent(templates[0].id)}`,
  );
  if (typeof preview.body?.html !== 'string' || preview.body.html.length < 100) {
    throw new Error('compiled mail template preview is invalid');
  }
  const probeRequestId = mutationRequestId('templates', 'read-only-probe');
  await apiRequest('admin', '/api/admin/templates', {
    method: 'POST',
    expected: 405,
    requestId: probeRequestId,
    body: { id: `workflow-${nonce}` },
  });
  await requireNoAudit(probeRequestId);
}
