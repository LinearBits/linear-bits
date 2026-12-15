import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { routeIsPublic, routeNeedsAdmin, routeRequiresServiceCredential, serverBuildTags } from './routes.mjs';

test('the route inventory compiles the embedded siblings that are present', (t) => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'route-tags-'));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const host = path.join(workspace, 'linear-bits-oss', 'backend');
  fs.mkdirSync(host, { recursive: true });
  fs.writeFileSync(path.join(host, 'go.mod'), 'require github.com/LinearBits/linear-job v0.0.0\n');
  assert.equal(serverBuildTags(host), 'no_erp ext_study_journal no_jobs');
  fs.mkdirSync(path.join(workspace, 'linear-job-oss', 'backend'), { recursive: true });
  fs.writeFileSync(path.join(workspace, 'linear-job-oss', 'backend', 'go.mod'), 'module github.com/LinearBits/linear-job\n');
  assert.equal(serverBuildTags(host), 'no_erp ext_study_journal jobs_embedded');
  const erp = path.join(workspace, 'linear-erp-oss', 'backend');
  fs.mkdirSync(erp, { recursive: true });
  fs.writeFileSync(path.join(erp, 'go.mod'), 'module github.com/LinearBits/linear-erp\n');
  assert.equal(serverBuildTags(host), 'no_erp ext_study_journal jobs_embedded');
  fs.appendFileSync(path.join(host, 'go.mod'), 'require github.com/LinearBits/linear-erp v0.0.0\n');
  assert.equal(serverBuildTags(host), 'erp_embedded ext_study_journal jobs_embedded');
});

test('ERP probes use an owner only for administrative requests', () => {
  assert.equal(routeNeedsAdmin({ pattern: '/api/erp/admin/overview' }), true);
  assert.equal(routeNeedsAdmin({ pattern: '/api/erp/workspaces' }), false);
  assert.equal(routeIsPublic({ method: 'GET', pattern: '/api/erp/status' }), true);
  assert.equal(routeIsPublic({ method: 'GET', pattern: '/api/erp/workspaces' }), false);
});

test('bearer and webhook routes reject browser-session-only probes', () => {
  for (const pattern of ['/api/extension/v1/ai-apply/claim', '/api/mcp', '/api/telegram/webhook']) {
    assert.equal(routeRequiresServiceCredential({ pattern }), true, pattern);
  }
  for (const pattern of [
    '/api/jobs/oauth/authorize',
    '/api/jobs/connected-apps',
    '/api/extension/v10/claim',
    '/api/mcp/other',
  ]) {
    assert.equal(routeRequiresServiceCredential({ pattern }), false, pattern);
  }
});
