/** Search-param key for the Session Toolkit tool the host last opened. */
const INTERVIEW_TOOL_QUERY = 'tool';

const TOOL_IDS = new Set([
  'poker',
  'polls',
  'picker',
  'timer',
  'notes',
  'pulse',
  'rubric',
  'questions',
  'retro',
]);

function isInterviewToolQuery(value: string | null | undefined): value is string {
  return !!value && TOOL_IDS.has(value);
}

export function readInterviewToolQuery(
  search = typeof window === 'undefined' ? '' : window.location.search,
): string | null {
  const tool = new URLSearchParams(search.startsWith('?') ? search : `?${search}`).get(
    INTERVIEW_TOOL_QUERY,
  );
  return isInterviewToolQuery(tool) ? tool : null;
}

/** Keep the invite URL on the tool the host opened from the HUD or the gallery. */
export function writeInterviewToolQuery(tool: string | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (tool && TOOL_IDS.has(tool)) url.searchParams.set(INTERVIEW_TOOL_QUERY, tool);
  else url.searchParams.delete(INTERVIEW_TOOL_QUERY);
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next === current) return;
  window.history.replaceState(window.history.state, '', next);
}
