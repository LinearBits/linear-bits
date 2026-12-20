export const step = {
  id: 'admin-docs',
  label: 'owner Docs handbook navigation, search, sources, and access',
  needs: ['identities'],
  async run({
    clickBrowser,
    clickBrowserByText,
    config,
    installCredential,
    navigateAndAssert,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  }) {
    await withAuditedBrowser(async (browser) => {
      await installCredential(browser, config.credentials.admin);
      await navigateAndAssert(browser, '/admin/docs', {
        selector: '[data-admin-workbench="docs"]',
      });
      await waitForBrowser(
        browser,
        'default Docs chapter',
        `(() => ({ ready: Boolean(document.querySelector('main[aria-label="ML architecture"]')) }))()`,
      );

      await clickBrowser(browser, '#docs-area-tab-app');
      await waitForBrowser(
        browser,
        'application Docs area',
        `(() => ({ ready: Boolean(document.querySelector('main[aria-label="System map"]')) && new URLSearchParams(location.search).get('section') === 'system' }))()`,
      );
      await clickBrowser(browser, '#docs-chapter-tab-delivery');
      await waitForBrowser(
        browser,
        'delivery Docs chapter',
        `(() => ({ ready: Boolean(document.querySelector('main[aria-label="Delivery & operations"]')) && new URLSearchParams(location.search).get('section') === 'delivery' }))()`,
      );
      await clickBrowserByText(browser, '[data-admin-workbench="docs"] button', 'Sources');
      await waitForBrowser(
        browser,
        'delivery source references',
        `(() => ({ ready: [...document.querySelectorAll('[role="dialog"] a')].some((link) => link.textContent.trim() === 'docs/BUILD.md') }))()`,
      );

      await navigateAndAssert(browser, '/admin/docs?component=runner', {
        text: 'Code runner & judge',
      });
      await waitForBrowser(
        browser,
        'component deep link',
        `(() => ({ ready: Boolean(document.querySelector('main[aria-label="System map"]')) && [...document.querySelectorAll('[role="dialog"] a')].some((link) => link.textContent.trim() === 'docs/code-run.md') }))()`,
      );

      await navigateAndAssert(browser, '/admin/docs', {
        selector: '[data-admin-workbench="docs"]',
      });
      await clickBrowserByText(browser, '[data-admin-workbench="docs"] button', 'Search');
      await setBrowserInput(
        browser,
        'input[placeholder="Search implementation details"]',
        'anomaly',
      );
      await waitForBrowser(
        browser,
        'Docs helper search',
        `(() => ({ ready: [...document.querySelectorAll('[aria-label="Matching Pad helpers"] button')].some((button) => button.textContent.includes('Anomaly detection')) }))()`,
      );
      await clickBrowserByText(
        browser,
        '[aria-label="Matching Pad helpers"] button span',
        'Anomaly detection',
      );
      await waitForBrowser(
        browser,
        'Docs search result',
        `(() => ({ ready: Boolean(document.querySelector('main[aria-label="Pad helpers"]')) && [...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.textContent.includes('Anomaly detection')) && new URLSearchParams(location.search).get('model') === 'anomaly' }))()`,
      );
    });

    for (const role of ['free', 'pro']) {
      await withAuditedBrowser(async (browser) => {
        await installCredential(browser, config.credentials[role]);
        await browser.navigate(new URL('/admin/docs', config.appUrl).href, config.timeoutMs);
        await waitForBrowser(
          browser,
          `${role} Docs access denial`,
          `(() => ({ ready: [...document.querySelectorAll('h1')].some((heading) => heading.textContent.trim() === 'Page not found') && !document.querySelector('[data-admin-workbench="docs"]') }))()`,
        );
      });
    }
    return 'owner handbook interactions loaded; Free/Pro denied';
  },
};
