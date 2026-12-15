/**
 * Interview Studio public surface.
 *
 * Console mode uses InterviewConsoleBar for transport and one left workspace
 * sidebar for canvas channels and session tools.
 * - Non-console live interview: InterviewHud wraps Studio primitives (clock,
 *   roster, session actions) so facilitation never forks a second timer/lock path.
 *
 * Dead paths removed: InterviewConsoleDock (widgets live as canvas panels),
 * ConsoleChannelToggles / PresenceBar / TimerWidget.
 */

export type StudioMode = 'prep' | 'practice' | 'live' | 'stage' | 'debrief';

/**
 * The single mode derivation — chrome and layout read the console phase from
 * here instead of re-deriving it from raw flags. Debrief wins (it is entered
 * deliberately from any phase); stage only exists while live.
 */
export function resolveStudioMode(s: {
  live: boolean;
  stageMode: boolean;
  debriefMode: boolean;
  practiceMode: boolean;
}): StudioMode {
  if (s.debriefMode) return 'debrief';
  if (s.live) return s.stageMode ? 'stage' : 'live';
  if (s.practiceMode) return 'practice';
  return 'prep';
}

export const STUDIO_MODE_LABEL: Record<StudioMode, string> = {
  prep: 'Prep',
  practice: 'Practice',
  live: 'Live',
  stage: 'Stage',
  debrief: 'Debrief',
};

export interface StudioLayoutPrefs {
  preset: 'auto' | 'code' | 'board' | 'split' | 'prep';
  /** Channel kinds that are unplugged (hidden). */
  mutedChannels: string[];
  maximizedKind?: string | null;
}
