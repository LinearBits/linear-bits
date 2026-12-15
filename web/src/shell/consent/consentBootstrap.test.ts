/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderDeploymentHead } from '../../../scripts/webDeployment.mts';
import { STORAGE_KEYS } from '@/store/storageKeys';

const indexHtml = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

type ConsentState = 'granted' | 'denied';
type ConsentUpdate = {
  analytics_storage: ConsentState;
  ad_storage: ConsentState;
  ad_user_data: ConsentState;
  ad_personalization: 'denied';
};
type ConsentBridge = {
  set: (analytics: boolean) => unknown;
  clear: () => void;
};
type ConsentWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __lpConsent?: ConsentBridge;
};

function commandParts(value: unknown): unknown[] {
  if (typeof value !== 'object' || value === null || !('length' in value)) return [];
  return Array.from(value as ArrayLike<unknown>);
}

function consentUpdates(dataLayer: unknown[]): ConsentUpdate[] {
  return dataLayer
    .map(commandParts)
    .filter(([command, action]) => command === 'consent' && action === 'update')
    .map(([, , update]) => update as ConsentUpdate);
}

let restoreInsertion: (() => void) | null = null;

function runBootstrap(
  storedAnalytics?: boolean,
  url = '/',
  disableExternalAnalytics = false,
  hostname = 'linearbits.com',
  origin = 'https://linearbits.com',
  containerId?: string,
) {
  const bootstrap = renderDeploymentHead(indexHtml, origin, {
    VITE_DISABLE_EXTERNAL_ANALYTICS: disableExternalAnalytics ? '1' : '',
    VITE_GTM_CONTAINER_ID: containerId,
  }).match(/<script>\s*(\(function \(\) \{[\s\S]*?\}\)\(\);)\s*<\/script>/)?.[1];
  expect(bootstrap).toBeTruthy();
  document.head.innerHTML = '<script id="anchor"></script>';
  document.body.innerHTML = '';
  window.localStorage.clear();
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(
    `https://${hostname}/`,
  );
  window.history.replaceState({}, '', url);

  const consentWindow = window as ConsentWindow;
  delete consentWindow.dataLayer;
  delete consentWindow.gtag;
  delete consentWindow.__lpConsent;

  if (storedAnalytics !== undefined) {
    window.localStorage.setItem(
      STORAGE_KEYS.CONSENT,
      JSON.stringify({ v: 1, analytics: storedAnalytics, ts: 1 }),
    );
  }

  const insertedScripts: HTMLScriptElement[] = [];
  const insertion = vi.spyOn(document.head, 'insertBefore').mockImplementation((newNode) => {
    if (newNode instanceof HTMLScriptElement) insertedScripts.push(newNode);
    return newNode;
  });
  window.eval(bootstrap!);
  // The spy stays armed after the bootstrap runs: a consent decision taken later
  // in the same document can inject the container, and restoring here would make
  // that injection invisible to the assertions.
  restoreInsertion = () => insertion.mockRestore();
  return {
    bridge: consentWindow.__lpConsent!,
    dataLayer: consentWindow.dataLayer!,
    gtmScripts: () =>
      insertedScripts.filter((script) =>
        script.src.startsWith('https://www.googletagmanager.com/gtm.js?id='),
      ),
  };
}

describe('Consent Mode bootstrap', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    restoreInsertion?.();
    restoreInsertion = null;
  });

  it('loads GTM after denied defaults for an undecided visitor', () => {
    const { dataLayer, gtmScripts } = runBootstrap();

    expect(commandParts(dataLayer[0])).toEqual([
      'consent',
      'default',
      {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
      },
    ]);
    expect(commandParts(dataLayer[1])).toEqual(['set', 'ads_data_redaction', true]);
    expect(dataLayer.some((entry) => (entry as { event?: string }).event === 'gtm.js')).toBe(true);
    expect(gtmScripts()).toHaveLength(1);
  });

  it.each([
    ['accepted', true, 'granted'],
    ['rejected', false, 'denied'],
  ] as const)('queues a stored %s choice before GTM starts', (_label, stored, expected) => {
    const { dataLayer, gtmScripts } = runBootstrap(stored);

    expect(consentUpdates(dataLayer)).toEqual([
      {
        analytics_storage: expected,
        ad_storage: expected,
        ad_user_data: expected,
        ad_personalization: 'denied',
      },
    ]);
    expect(dataLayer.some((entry) => (entry as { event?: string }).event === 'gtm.js')).toBe(true);
    expect(gtmScripts()).toHaveLength(1);
  });

  it.each(['/admin', '/activate?token=secret', '/#access_token=secret'])(
    'does not load GTM on a sensitive URL: %s',
    (url) => {
      const { dataLayer, gtmScripts } = runBootstrap(undefined, url);

      expect(commandParts(dataLayer[0]).slice(0, 2)).toEqual(['consent', 'default']);
      expect(commandParts(dataLayer[1])).toEqual(['set', 'ads_data_redaction', true]);
      expect(gtmScripts()).toHaveLength(0);
    },
  );

  it('keeps the container disabled in an isolated audit even after consent is accepted', () => {
    const { bridge, gtmScripts } = runBootstrap(undefined, '/', true);
    expect(gtmScripts()).toHaveLength(0);
    bridge.set(true);
    expect(gtmScripts()).toHaveLength(0);
  });

  it('loads only the configured container on a fork origin', () => {
    const { gtmScripts } = runBootstrap(
      true,
      '/',
      false,
      'learn.example.test',
      'https://learn.example.test',
      'GTM-EXAMPLE',
    );
    expect(gtmScripts().map((script) => script.src)).toEqual([
      'https://www.googletagmanager.com/gtm.js?id=GTM-EXAMPLE',
    ]);
  });

  it.each(['learn-dev.linearbits.com', 'preview.up.railway.app', 'localhost'])(
    'never loads the production GTM container on %s after consent',
    (hostname) => {
      const { bridge, gtmScripts } = runBootstrap(true, '/', false, hostname);
      expect(gtmScripts()).toHaveLength(0);
      bridge.set(true);
      expect(gtmScripts()).toHaveLength(0);
    },
  );

  it('starts the container when a visitor accepts after leaving the URL that blocked it', () => {
    const { bridge, dataLayer, gtmScripts } = runBootstrap(undefined, '/activate?token=secret');
    expect(gtmScripts()).toHaveLength(0);

    // Activation redeems the token and routes into the hub without a reload, so
    // the banner is answered on an ordinary page in the same document.
    window.history.replaceState({}, '', '/learn');
    bridge.set(true);

    expect(gtmScripts()).toHaveLength(1);
    expect(dataLayer.some((entry) => (entry as { event?: string }).event === 'gtm.js')).toBe(true);
  });

  it('leaves the container out of an admin document even after an accept', () => {
    const { bridge, gtmScripts } = runBootstrap(undefined, '/admin');

    bridge.set(true);

    expect(gtmScripts()).toHaveLength(0);
  });

  it('blocks custom and non-Google container tags until a decision grants analytics', () => {
    const { dataLayer } = runBootstrap();

    const blocklist = dataLayer.findIndex((entry) => 'gtm.blocklist' in (entry as object));
    const start = dataLayer.findIndex((entry) => (entry as { event?: string }).event === 'gtm.js');
    expect(blocklist).toBeGreaterThanOrEqual(0);
    // Read once at container load, so it has to be queued ahead of the start event.
    expect(blocklist).toBeLessThan(start);
    expect((dataLayer[blocklist] as Record<string, unknown>)['gtm.blocklist']).toEqual([
      'customScripts',
      'html',
      'customPixels',
      'nonGoogleScripts',
    ]);
  });

  it.each([
    ['accepted', true, false],
    ['rejected', false, true],
  ] as const)('honours a stored %s choice in the blocklist', (_label, stored, blocked) => {
    const { dataLayer } = runBootstrap(stored);

    expect(dataLayer.some((entry) => 'gtm.blocklist' in (entry as object))).toBe(blocked);
  });

  it('holds the banner for a minute on open, and shows it at once when reopened', () => {
    vi.useFakeTimers();
    try {
      const { bridge } = runBootstrap();

      expect(indexHtml).toContain('html:not([data-consent-due]) #consent-root');
      expect(document.documentElement.hasAttribute('data-consent-due')).toBe(false);

      vi.advanceTimersByTime(59_999);
      expect(document.documentElement.hasAttribute('data-consent-due')).toBe(false);

      vi.advanceTimersByTime(1);
      expect(document.documentElement.hasAttribute('data-consent-due')).toBe(true);

      document.documentElement.removeAttribute('data-consent-due');
      bridge.clear();
      expect(document.documentElement.hasAttribute('data-consent-due')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps GTM loaded once while reject, accept, and withdrawal update consent', () => {
    const { bridge, dataLayer, gtmScripts } = runBootstrap();

    bridge.set(false);
    bridge.set(true);
    bridge.clear();

    expect(consentUpdates(dataLayer)).toEqual([
      {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
      {
        analytics_storage: 'granted',
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'denied',
      },
      {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(gtmScripts()).toHaveLength(1);
  });
});
