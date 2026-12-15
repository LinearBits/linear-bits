import { ADMIN_WORKFLOW_MODULES, isDeniedStatus } from '../../learnWorkflowAudit.lib.mjs';

/**
 * The permission half of the admin contract, for every registered module.
 *
 * Free and Pro sessions must be refused every admin read path, and the owner
 * session must get a workbench that actually rendered — an admin page that
 * boots into "Access denied" or an empty shell answers 200 just the same, so
 * the browser pass checks the rendered main region, not the status code.
 */
export const step = {
  id: 'admin-reads',
  label: `all ${ADMIN_WORKFLOW_MODULES.length} admin module permission and read contracts`,
  needs: ['identities'],
  async run(ctx) {
    await verifyAdminPermissionsAndReads(ctx);
    return 'Free/Pro denied; owner workbenches loaded';
  },
};

async function verifyAdminPermissionsAndReads({
  apiRequest,
  config,
  installCredential,
  navigateAndAssert,
  withAuditedBrowser,
}) {
  for (const role of ['free', 'pro']) {
    for (const module of ADMIN_WORKFLOW_MODULES) {
      if (!module.readPath) continue;
      const denied = await apiRequest(role, module.readPath, { expected: [401, 403] });
      if (!isDeniedStatus(denied.status)) {
        throw new Error(`${role} unexpectedly read admin module ${module.id}`);
      }
    }
  }
  for (const module of ADMIN_WORKFLOW_MODULES) {
    if (!module.readPath) continue;
    await apiRequest('admin', module.readPath);
  }

  await withAuditedBrowser(async (browser) => {
    await installCredential(browser, config.credentials.admin);
    for (const module of ADMIN_WORKFLOW_MODULES) {
      await navigateAndAssert(browser, `/admin/${module.path}`, {
        selector: module.selector,
        text: module.title,
        settleMs: 400,
      });
      const state = await browser.evaluate(`(() => {
        const body = document.body?.innerText ?? '';
        return {
          denied: /Access denied|Admin API unreachable|Backend unavailable/.test(body),
          hasMain: Boolean(document.querySelector('main')),
          mainText: document.querySelector('main')?.innerText?.trim().length ?? 0,
          pathname: location.pathname,
        };
      })()`);
      if (
        state.denied ||
        !state.hasMain ||
        state.mainText < 40 ||
        state.pathname !== `/admin/${module.path}`
      ) {
        throw new Error(`${module.id} admin module did not render an authorized workbench`);
      }
    }
  });
}
