/**
 * Interview Studio public surface.
 *
 * The interview page is ONE transport bar (InterviewConsoleBar: identity/home ·
 * board/tools · clock/record · launch/actions · settings) over the shared
 * board, where the interviewer's tools are cards. A non-console live
 * interview uses InterviewHud over the Studio primitives.
 *
 * Only what the shells consume is re-exported here; everything else is
 * imported from its own module (e.g. `./console/studioStore`).
 */
export { StudioSessionProvider } from './StudioSessionProvider';
export { channelFor } from '@/lib/canvas/consoleChannels';
export { layoutConsolePanels, reorderedColumnIds, type ConsolePreset } from './consoleLayout';
export { recordEvent, recordCandidateInteraction } from './sessionTimeline';
