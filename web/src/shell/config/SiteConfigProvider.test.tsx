/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';

const { platformFetchResult, publishFlagMirrors, setCatalogFreeSet, reportCrash } = vi.hoisted(
  () => ({
    platformFetchResult: vi.fn(),
    publishFlagMirrors: vi.fn(),
    setCatalogFreeSet: vi.fn(),
    reportCrash: vi.fn(),
  }),
);

vi.mock('@/platform/api/platformClient', () => ({ platformFetchResult }));
vi.mock('./flagMirrors', () => ({ publishFlagMirrors }));
vi.mock('@/content/catalogLock', () => ({ setCatalogFreeSet }));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));
vi.mock('./loadMemoryRoomOverrides', () => ({ loadMemoryRoomOverrides: vi.fn(async () => {}) }));
vi.mock('./loadMemoryRoomAnnotations', () => ({
  loadMemoryRoomAnnotations: vi.fn(async () => {}),
}));

import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { SiteConfigProvider } from './SiteConfigProvider';
// The document the Lighthouse release-gate fixture serves for
// /api/config/site — scripts/lighthousePreview.mjs reads this same file and
// writes it verbatim. Imported rather than restated so the assertion below
// fails if the fixture ever goes back to a body the provider refuses.
import lighthouseSiteConfig from '../../../scripts/lighthouseSiteConfig.json';

function Probe() {
  const { configTrusted, fromRemote, settled, error } = useSiteConfig();
  return (
    <div
      data-testid="probe"
      data-trusted={String(configTrusted)}
      data-from-remote={String(fromRemote)}
      data-settled={String(settled)}
      data-error={error ?? ''}
    />
  );
}

function probe() {
  return screen.getByTestId('probe');
}

const GOOD_CONFIG = {
  featureFlags: { billing: false },
  homeHeroPageSlug: '',
  maintenance: { enabled: false, message: '' },
} as unknown as SiteConfig;

function okResult(data: unknown) {
  return { ok: true as const, status: 200, data };
}

/** happy-dom exposes `visibilityState`/`hidden` as read-only getters. */
let visibility: DocumentVisibilityState = 'visible';
function setVisibility(next: DocumentVisibilityState) {
  visibility = next;
  document.dispatchEvent(new Event('visibilitychange'));
}

async function mountProvider() {
  await act(async () => {
    render(
      <SiteConfigProvider>
        <Probe />
      </SiteConfigProvider>,
    );
  });
}

/**
 * Advance fake time in slices, each in its own `act`.
 *
 * One long `advanceTimersByTimeAsync` cannot walk a retry LADDER: React commits
 * the state change that re-arms the next backoff timer on a task the fake clock
 * does not drive, so a single advance only ever fires the timer that was armed
 * when it started. A slice per rung lets each retry schedule the next.
 */
async function advanceInSlices(slices: number, sliceMs: number) {
  for (let i = 0; i < slices; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(sliceMs);
    });
  }
}

/** Let the queued fetch promise settle without letting real time pass. */
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('SiteConfigProvider', () => {
  beforeEach(() => {
    visibility = 'visible';
    delete (globalThis as typeof globalThis & { __linearBitsConfigData__?: unknown })
      .__linearBitsConfigData__;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => visibility === 'hidden',
    });
    vi.useFakeTimers({ shouldAdvanceTime: false });
    platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('a 200 that is not a config document', () => {
    // `platformFetchResult` resolves `data: null` for an empty body and
    // swallows a JSON.parse throw, so an SPA fallback (or an edge proxy's HTML
    // error page) answering /api/config/site with status 200 reaches the
    // provider as a *success*. Trusting it discards every operator override and
    // resolves the fail-closed flags to their shipped defaults instead of off.
    it('does not trust a null body', async () => {
      platformFetchResult.mockResolvedValue(okResult(null));
      await mountProvider();

      expect(probe().dataset.trusted).toBe('false');
      expect(probe().dataset.fromRemote).toBe('false');
      expect(probe().dataset.settled).toBe('true');
      expect(probe().dataset.error).not.toBe('');
      // The mirrors run outside React, so they must hear the same verdict.
      expect(publishFlagMirrors).toHaveBeenLastCalledWith(
        expect.anything(),
        false,
        expect.anything(),
      );
      expect(reportCrash).toHaveBeenCalled();
    });

    it('does not trust an HTML error page parsed as a string', async () => {
      platformFetchResult.mockResolvedValue(okResult('<!doctype html><html></html>'));
      await mountProvider();

      expect(probe().dataset.trusted).toBe('false');
      expect(probe().dataset.fromRemote).toBe('false');
    });

    it('does not trust a body without featureFlags', async () => {
      platformFetchResult.mockResolvedValue(okResult({ maintenance: { enabled: true } }));
      await mountProvider();

      expect(probe().dataset.trusted).toBe('false');
    });

    it('schedules a retry even though the status was 2xx', async () => {
      platformFetchResult.mockResolvedValue(okResult(null));
      await mountProvider();
      expect(platformFetchResult).toHaveBeenCalledTimes(1);

      platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_100);
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(2);
      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
    });

    it('stops retrying once the backoff ladder is exhausted', async () => {
      platformFetchResult.mockResolvedValue(okResult(null));
      await mountProvider();
      expect(platformFetchResult).toHaveBeenCalledTimes(1);

      // Nine slices of 31s: longer than any rung of the ladder (1s, 2s, 4s, 8s,
      // 16s, then 30s forever) so an uncapped loop retries in every one of
      // them, and 279s total so the 5-minute revalidation poll never fires —
      // every call counted here is a backoff retry. Uncapped that is 9 retries
      // and rising for the life of the session; capped it is 6 and done.
      await advanceInSlices(9, 31_000);

      expect(platformFetchResult).toHaveBeenCalledTimes(1 + 6);
    });

    it('does not let the revalidation poll re-arm the exhausted ladder', async () => {
      platformFetchResult.mockResolvedValue(okResult(null));
      await mountProvider();
      await advanceInSlices(9, 31_000);
      const exhausted = platformFetchResult.mock.calls.length;

      // Cross the 5-minute poll boundary (279s + 31s), then keep going well
      // past it. The poll still runs — it is the way back once the body
      // recovers — but its failure must leave the retry counter saturated
      // instead of starting a fresh 1s/2s/4s… ladder underneath it, so exactly
      // one extra call may appear in these five slices.
      await advanceInSlices(5, 31_000);

      expect(platformFetchResult).toHaveBeenCalledTimes(exhausted + 1);
    });

    it('keeps the last good config when a bad body arrives after a success', async () => {
      await mountProvider();
      expect(probe().dataset.trusted).toBe('true');
      publishFlagMirrors.mockClear();

      platformFetchResult.mockResolvedValue(okResult('<!doctype html>'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
      });

      // Operator overrides already in hand must survive a bad answer: resetting
      // to DEFAULT_SITE_CONFIG here would silently undo every live flip.
      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
      expect(publishFlagMirrors).not.toHaveBeenCalled();
    });

    it('reports a merge crash that follows an invalid payload', async () => {
      platformFetchResult.mockResolvedValue(okResult(null));
      await mountProvider();
      expect(reportCrash).toHaveBeenCalledTimes(1);

      // Separate latches: the payload report must not stand in for a genuine
      // merge/publish throw later in the same session, which is the only signal
      // that every visitor is now running on DEFAULT_SITE_CONFIG.
      platformFetchResult.mockRejectedValue(new Error('merge exploded'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_100);
      });

      expect(reportCrash).toHaveBeenCalledTimes(2);
      expect(reportCrash).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ where: 'site-config-refresh-crash' }),
      );
    });

    it('trusts the document the Lighthouse release-gate fixture serves', async () => {
      // scripts/lighthousePreview.mjs is the API for every traced page in
      // `check:lighthouse-budget`. A body this provider refuses boots each of
      // those pages distrusted — gated surfaces render differently from
      // production and the run measures a retry loop instead of the app.
      platformFetchResult.mockResolvedValue(
        okResult(JSON.parse(JSON.stringify(lighthouseSiteConfig))),
      );
      await mountProvider();

      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
      expect(probe().dataset.error).toBe('');
      expect(reportCrash).not.toHaveBeenCalled();

      // And no retry was scheduled behind it.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(1);
    });

    it('still trusts a well-formed body', async () => {
      await mountProvider();
      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
      expect(publishFlagMirrors).toHaveBeenLastCalledWith(
        expect.anything(),
        true,
        expect.anything(),
      );
    });
  });

  it('re-sends a read cancelled by the boot identity change instead of settling on defaults', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: false as const,
        status: 0,
        error: 'Request superseded by an account change',
        reason: 'audience-changed',
      })
      .mockResolvedValue(okResult(GOOD_CONFIG));

    await mountProvider();
    await flush();

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
    expect(probe().dataset.trusted).toBe('true');
    expect(probe().dataset.fromRemote).toBe('true');
    expect(probe().dataset.error).toBe('');
    expect(publishFlagMirrors).not.toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.anything(),
    );
  });

  it('uses a valid boot payload before the refresh effect settles', () => {
    (
      globalThis as typeof globalThis & { __linearBitsConfigData__?: unknown }
    ).__linearBitsConfigData__ = GOOD_CONFIG;
    platformFetchResult.mockReturnValue(new Promise(() => {}));

    render(
      <SiteConfigProvider>
        <Probe />
      </SiteConfigProvider>,
    );

    expect(probe().dataset.trusted).toBe('true');
    expect(probe().dataset.fromRemote).toBe('true');
    expect(probe().dataset.settled).toBe('true');
  });

  it('mirrors a boot payload for non-React readers even when the first refresh fails', async () => {
    (
      globalThis as typeof globalThis & { __linearBitsConfigData__?: unknown }
    ).__linearBitsConfigData__ = GOOD_CONFIG;
    platformFetchResult.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'Service unavailable',
    });

    await mountProvider();

    expect(publishFlagMirrors).toHaveBeenCalledTimes(1);
    expect(publishFlagMirrors).toHaveBeenCalledWith(
      expect.objectContaining({ featureFlags: expect.objectContaining({ billing: false }) }),
      true,
      expect.anything(),
    );
    expect(publishFlagMirrors).not.toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.anything(),
    );
    expect(probe().dataset.trusted).toBe('true');
  });

  describe('the retry budget', () => {
    const failedResult = { ok: false as const, status: 500, error: 'upstream is down' };

    /** One hidden→visible round trip, with no fake time elapsing. */
    async function flipTab() {
      await act(async () => {
        setVisibility('hidden');
        await flush();
      });
      await act(async () => {
        setVisibility('visible');
        await flush();
      });
    }

    it('does not spend the backoff budget on visibility-driven revalidations', async () => {
      platformFetchResult.mockResolvedValue(failedResult);
      await mountProvider();
      expect(platformFetchResult).toHaveBeenCalledTimes(1);

      // Six tab switches — as many as the ladder has rungs — with the fake
      // clock frozen. The cap is a WALL-CLOCK budget ("about a minute of
      // trying"); an event that spends no wall clock must not spend a rung, or
      // an afternoon of ordinary tab switching silently retires the provider's
      // only self-healing path.
      for (let i = 0; i < 6; i += 1) await flipTab();

      // Nothing elapsed, so the immediate-retry path is rate-limited off and
      // the pending rung is still the one armed at boot.
      expect(platformFetchResult).toHaveBeenCalledTimes(1);

      platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });

      // The ladder is still alive: the first rung fires and the session heals.
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
    });

    it('still lets an event-driven retry through once the rate limit has passed', async () => {
      platformFetchResult.mockResolvedValue(failedResult);
      await mountProvider();

      // The resume-from-sleep case the immediate retry exists for: `online`
      // after real time has passed must not wait out the remaining backoff.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      const scheduled = platformFetchResult.mock.calls.length;
      platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
      await act(async () => {
        window.dispatchEvent(new Event('online'));
        await flush();
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(scheduled + 1);
      expect(probe().dataset.trusted).toBe('true');
    });

    it('still stops the ladder at the cap for a persistently unreachable config', async () => {
      platformFetchResult.mockResolvedValue(failedResult);
      await mountProvider();

      // Nine slices longer than the longest rung, kept under the 5-minute poll.
      await advanceInSlices(9, 31_000);

      expect(platformFetchResult).toHaveBeenCalledTimes(1 + 6);
    });

    it('resets the failure counter after a success between failures', async () => {
      platformFetchResult.mockResolvedValue(failedResult);
      await mountProvider();

      // Climb two rungs (1s, 2s), then let the third attempt succeed.
      await advanceInSlices(3, 4_100);
      expect(platformFetchResult).toHaveBeenCalledTimes(4);
      platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_100);
      });
      expect(probe().dataset.fromRemote).toBe('true');
      const healed = platformFetchResult.mock.calls.length;

      // Break it again and cross the poll boundary so the next failure starts a
      // fresh ladder. It must re-arm at the FIRST rung — a counter that kept
      // climbing would put the next retry 30s out instead of 1s.
      platformFetchResult.mockResolvedValue(failedResult);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(healed + 1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_100);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(healed + 2);
    });

    it('keeps refreshing after the ladder has gone terminal', async () => {
      platformFetchResult.mockResolvedValue(failedResult);
      await mountProvider();
      await advanceInSlices(9, 31_000);
      const exhausted = platformFetchResult.mock.calls.length;

      // Terminal for the retry LADDER is not terminal for refreshing: a tab
      // that comes back after the staleness window still re-reads the config,
      // and a recovered backend is picked up there.
      platformFetchResult.mockResolvedValue(okResult(GOOD_CONFIG));
      setVisibility('hidden');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000);
      });
      await act(async () => {
        setVisibility('visible');
        await flush();
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(exhausted + 1);
      expect(probe().dataset.trusted).toBe('true');
      expect(probe().dataset.fromRemote).toBe('true');
    });
  });

  describe('revalidation in a live session', () => {
    it('refetches when a SUCCESSFUL session becomes visible again after the staleness window', async () => {
      await mountProvider();
      expect(platformFetchResult).toHaveBeenCalledTimes(1);

      setVisibility('hidden');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000);
      });
      await act(async () => {
        setVisibility('visible');
        await flush();
      });

      // Without this the only revalidation paths early-return on
      // `failureStreak === 0`, which every success resets — so an operator flip
      // never reaches an open tab.
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
    });

    it('does not refetch on a visibility flip inside the staleness window', async () => {
      await mountProvider();

      setVisibility('hidden');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      await act(async () => {
        setVisibility('visible');
        await flush();
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(1);
    });

    it('refetches a stale session when the network comes back', async () => {
      await mountProvider();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000);
      });
      await act(async () => {
        window.dispatchEvent(new Event('online'));
        await flush();
      });

      // The resume-from-sleep path: a laptop that wakes hours after a flag flip
      // fires `online` without necessarily crossing the poll boundary first.
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
    });

    it('polls a visible tab', async () => {
      await mountProvider();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(2);
    });

    it('keeps the config referentially equal across an identical poll payload', async () => {
      const identities = new Set<unknown>();
      function IdentityProbe() {
        identities.add(useSiteConfig().config);
        return null;
      }
      await act(async () => {
        render(
          <SiteConfigProvider>
            <IdentityProbe />
          </SiteConfigProvider>,
        );
      });
      const settled = identities.size;
      expect(publishFlagMirrors).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
      expect(identities.size).toBe(settled);
      expect(publishFlagMirrors).toHaveBeenCalledTimes(1);

      platformFetchResult.mockResolvedValue(
        okResult({ ...GOOD_CONFIG, featureFlags: { billing: true } }),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(3);
      expect(identities.size).toBe(settled + 1);
      expect(publishFlagMirrors).toHaveBeenCalledTimes(2);
    });

    it('does not re-render consumers for a poll that changes nothing', async () => {
      let renders = 0;
      function ValueProbe() {
        useSiteConfig();
        renders += 1;
        return null;
      }
      await act(async () => {
        render(
          <SiteConfigProvider>
            <ValueProbe />
          </SiteConfigProvider>,
        );
      });
      const settled = renders;

      // Every gate, the route table and the app shell read this context: a
      // background revalidation must not swap its value while it waits on the
      // network, nor again when an unchanged document lands.
      let answer!: (result: unknown) => void;
      platformFetchResult.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
      });
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
      expect(renders).toBe(settled);

      await act(async () => {
        answer(okResult(GOOD_CONFIG));
      });
      expect(renders).toBe(settled);
    });

    it('skips the poll while the tab is hidden', async () => {
      await mountProvider();
      setVisibility('hidden');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3 * 5 * 60_000);
      });

      expect(platformFetchResult).toHaveBeenCalledTimes(1);
    });
  });
});
