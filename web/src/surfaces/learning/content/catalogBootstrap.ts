import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  pullContentBrowse,
  pullContentCatalog,
  pullContentPatterns,
} from '@/platform/api/contentApi';
import { catalogFromApi } from '@/content/catalogFromApiCore';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import { setLivePatterns } from '@/content/patternsLive';
import { liveCourseGroups } from '@/content/courseGrouping';
import type { Catalog } from '@/content/catalog';
import { currentFallbackCatalog } from './runtimeFallbackCatalog';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { PlatformResult } from '@/platform/api/platformClient';
import { isCatalogAbortError, isExpectedCatalogCancellation } from './catalogHelpers';

export type CatalogSource = 'static' | 'api';

export type BootstrapResult = {
  catalog: Catalog;
  source: CatalogSource;
  error: string | null;
};

export const FALLBACK_ENRICHMENT_DELAY_MS = import.meta.env.PROD ? 30_000 : 0;

/**
 * Pull live catalog/taxonomy/patterns; fall back to the static snapshot on failure.
 * `fresh` skips the browser's cached catalog (any refresh after the first pull).
 */
export async function bootstrapFromApi(
  signal: AbortSignal,
  fresh: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<BootstrapResult> {
  try {
    // Kick the enrichment-meta chunks off alongside the content pulls: a
    // dynamic import keeps the full PLUGIN_META out of this chunk's static
    // closure, and starting it here means it never adds wall-clock. Course-pack
    // problems take their tags and summaries from their own small chunk; if it
    // fails to load they keep the boot summary rather than failing the pull.
    const pluginMetaModule = import('@/core/pluginMetaSummary');
    const packMetaModule = import('@/core/packProblemMeta').catch(() => null);
    // Browse and patterns do not depend on the course response; fan out.
    const [coursesRes, browseRes, patternsRes] = await Promise.all([
      pullContentCatalog(signal, { fresh, ...{ runtime } }),
      pullContentBrowse(signal, runtime),
      pullContentPatterns(signal, runtime),
    ]);
    if (signal.aborted) throw new DOMException('Catalog request superseded', 'AbortError');

    // An empty course list is treated as no catalog, exactly like browse below.
    // The server normalises a missing result to `[]` and answers 200 (and caches
    // it), and `catalogFromApi([])` returns a real-but-empty catalog object that
    // is truthy — so an unseeded or truncated content DB used to install a
    // zero-content catalog, discard the bundled snapshot, report no error and
    // schedule no retry.
    const courses = coursesRes.ok && coursesRes.data?.length ? coursesRes.data : null;
    const browse = browseRes.ok ? browseRes.data : null;
    const patterns = patternsRes.ok ? patternsRes.data : null;

    // Build groups without mutating live taxonomy yet — a failed catalog must
    // not leave browse/patterns half-applied from a racing pull.
    const groups = browse
      ? browse.categories
          .filter((category) => category.curriculumContract !== 'lesson-only')
          .map((category) => ({
            id: category.id,
            title: category.title,
            summary: category.summary ?? '',
            icon: category.icon ?? '',
          }))
      : liveCourseGroups(runtime);

    const [{ getPluginMeta: getSummaryMeta }, packMeta] = await Promise.all([
      pluginMetaModule,
      packMetaModule,
    ]);
    const getPluginMeta = packMeta
      ? (id: string) => packMeta.getPackProblemMeta(id) ?? getSummaryMeta(id)
      : getSummaryMeta;
    const fromApi = catalogFromApi(courses, groups, { getPluginMeta });
    if (fromApi) {
      if (browse) setLiveTaxonomy(browse, runtime);
      if (patterns != null) setLivePatterns(patterns, runtime);
      return { catalog: fromApi, source: 'api', error: null };
    }

    // In this branch, a successful course response that could not build a
    // catalog is itself invalid, even when the companion requests were cancelled.
    const invalidSuccessfulCatalog = coursesRes.ok;
    const message = invalidSuccessfulCatalog
      ? 'Live catalog response was empty or invalid; using static fallback'
      : (!coursesRes.ok && coursesRes.error) ||
        (!browseRes.ok && browseRes.error) ||
        (!patternsRes.ok && patternsRes.error) ||
        'Live catalog unavailable; using static fallback';
    if (import.meta.env.DEV) console.warn('[catalog]', message);
    // platformClient only reports 5xx/network, so the case this branch was
    // written for — a 200 carrying an empty course list — reached no sink at
    // all, and a whole session served bundled content invisibly.
    const failures: PlatformResult<unknown>[] = [coursesRes, browseRes, patternsRes].filter(
      (result) => !result.ok,
    );
    if (
      invalidSuccessfulCatalog ||
      failures.length === 0 ||
      !failures.every(isExpectedCatalogCancellation)
    ) {
      reportCrash(new Error(message), {
        where: 'catalog-bootstrap',
        extra: { courses: coursesRes.ok, browse: browseRes.ok, patterns: patternsRes.ok },
      });
    }
    return { catalog: currentFallbackCatalog(), source: 'static', error: message };
  } catch (err) {
    // A newer refresh (audience change, unmount, or Strict Mode remount) aborted
    // this pull. That is not an outage — do not warn, crash-report, or demote.
    if (signal.aborted || isCatalogAbortError(err)) throw err;
    const message = err instanceof Error ? err.message : 'catalog load failed';
    if (import.meta.env.DEV) console.warn('[catalog] API load failed; using static fallback', err);
    reportCrash(err, { where: 'catalog-bootstrap-crash' });
    return { catalog: currentFallbackCatalog(), source: 'static', error: message };
  }
}
