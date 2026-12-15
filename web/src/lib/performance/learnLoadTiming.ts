/** Learn load timing marks for route probes and development diagnostics. */

const OPEN_MARK = 'learn-open-start';
const CATALOG_MARK = 'learn-catalog-bootstrap-start';
const ROUTE_BOOT_MARK = 'learn-route-boot-start';
const ROUTE_SHELL_MARK = 'learn-route-shell-ready';
const ROUTE_CONTENT_MARK = 'learn-route-first-useful-content';

function canRecordRouteMark(): boolean {
  return typeof performance !== 'undefined' && typeof performance.mark === 'function';
}

/** Replace `name` with a fresh mark; never throws (marks are diagnostics only). */
function replaceMark(name: string, detail?: Record<string, string>): void {
  try {
    performance.clearMarks?.(name);
    try {
      performance.mark(name, detail ? { detail } : undefined);
    } catch {
      // Engines without the options bag (or an uncloneable detail).
      performance.mark(name);
    }
  } catch {
    // Unsupported — ignore.
  }
}

function recordRouteMark(name: string, surface: string): void {
  if (!canRecordRouteMark()) return;
  replaceMark(name, { surface });
}

function canMark(): boolean {
  return (
    import.meta.env.DEV &&
    typeof performance !== 'undefined' &&
    typeof performance.mark === 'function'
  );
}

function measureFrom(startMark: string, endName: string, detail?: Record<string, string>): void {
  if (!canMark()) return;
  try {
    const endMark = `${endName}-end`;
    performance.mark(endMark);
    try {
      performance.measure(endName, startMark, endMark);
      const entries = performance.getEntriesByName(endName, 'measure');
      const last = entries[entries.length - 1];
      if (last && typeof console !== 'undefined') {
        const suffix = detail ? ` ${JSON.stringify(detail)}` : '';
        // DEV-only by the canMark() guard above; the one sanctioned info log.
        // eslint-disable-next-line no-console
        console.info(`[learn-perf] ${endName}: ${last.duration.toFixed(1)}ms${suffix}`);
      }
    } catch {
      // Missing start mark or measure unsupported — ignore.
    } finally {
      performance.clearMarks(startMark);
      performance.clearMarks(endMark);
      performance.clearMeasures(endName);
    }
  } catch {
    // Unsupported or overlapping — ignore.
  }
}

/** Call when navigation begins opening a studio item (openProblem / enterProblemInMode / popstate). */
export function markLearnOpenStart(itemId: string, kind?: string): void {
  if (!canMark()) return;
  replaceMark(OPEN_MARK, { itemId, kind: kind ?? '' });
}

/** Call when the problem plugin + first frame are ready to paint. */
export function markLearnPluginReady(itemId: string): void {
  measureFrom(OPEN_MARK, 'learn-open-plugin-ready', { itemId });
}

/** Call when a lesson body is available for render (API or embedded). */
export function markLearnLessonBodyReady(itemId: string): void {
  measureFrom(OPEN_MARK, 'learn-open-lesson-body-ready', { itemId });
}

/** Call when catalog bootstrap (API or fallback settle) begins. */
export function markCatalogBootstrapStart(): void {
  if (!canMark()) return;
  replaceMark(CATALOG_MARK);
}

/** Call when catalog bootstrap finishes. */
export function markCatalogBootstrapEnd(source: string): void {
  measureFrom(CATALOG_MARK, 'learn-catalog-bootstrap', { source });
}

/** Cold-entry origin used by production-preview performance probes. */
export function markLearnRouteBootStart(surface: string): void {
  recordRouteMark(ROUTE_BOOT_MARK, surface);
}

/** App chrome and its route-shaped fallback have committed. */
export function markLearnRouteShellReady(surface: string): void {
  recordRouteMark(ROUTE_SHELL_MARK, surface);
}

/** The gated route component has committed with its immediate static data source. */
export function markLearnFirstUsefulContentReady(surface: string): void {
  recordRouteMark(ROUTE_CONTENT_MARK, surface);
}
