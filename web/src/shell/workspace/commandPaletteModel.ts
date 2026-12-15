import type { Item } from '@/content';
import type { SearchDocument } from '@/lib/search';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import type { CanvasInterviewControls } from '@/store/workspace';

export interface CommandPaletteCommand {
  id: string;
  label: string;
  hint?: string;
  keywords?: string[];
  /**
   * The flags this command's destination enforces, declared on the command the
   * same way `interviewToolkit.ts` declares them on a tile.
   *
   * Every palette command is stamped `kind: 'action'` for scoring, and the
   * palette's per-hit destination check waves `action` through — so a command
   * that navigates can only be withheld by filtering on this field where the
   * command array is built. Omit it for commands that stay inside the current
   * surface (mode switches, theme, share) — an empty gate is always open.
   */
  flags?: readonly FeatureFlagKey[];
  run: () => void;
}

/**
 * `scoreDocument` caches its lowercased/compacted field blob on the document
 * object, so handing it a freshly built document per recompute meant that cache
 * never hit and every command was re-blobbed each time. Commands are stable
 * objects, so the document keyed on one is stable too.
 */
const commandDocs = new WeakMap<CommandPaletteCommand, SearchDocument>();

/** The palette's search document for a command; `panel:`/`effect:` ids score into their own sections. */
export function commandToSearchDoc(command: CommandPaletteCommand): SearchDocument {
  const cached = commandDocs.get(command);
  if (cached) return cached;
  const doc: SearchDocument = {
    kind: command.id.startsWith('panel:')
      ? 'panel'
      : command.id.startsWith('effect:')
        ? 'effect'
        : 'action',
    id: command.id,
    title: command.label,
    ...(command.hint ? { subtitle: command.hint } : {}),
    ...(command.keywords?.length ? { keywords: command.keywords } : {}),
  };
  commandDocs.set(command, doc);
  return doc;
}

export type CommandSelectionKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End';

export function resolveCommandSelection(
  current: number,
  count: number,
  key: CommandSelectionKey,
): number {
  if (count <= 0) return 0;
  const clamped = Math.min(Math.max(current, 0), count - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return (clamped + (key === 'ArrowDown' ? 1 : -1) + count) % count;
}

export function buildOpenProblemCommand(
  item: Item,
  openProblem: (id: string) => void,
): CommandPaletteCommand {
  return {
    id: `open:${item.id}`,
    label: `Open ${item.title}`,
    hint: item.difficulty ?? 'problem',
    keywords: compactKeywords([
      item.id,
      item.pluginId,
      item.summary,
      item.courseId,
      item.topicId,
      item.source?.label,
      ...item.tags,
    ]),
    run: () => openProblem(item.id),
  };
}

function compactKeywords(values: Array<string | undefined>): string[] {
  return Array.from(
    new Set(values.map((value) => value?.trim()).filter((value): value is string => !!value)),
  );
}

/** The prep panel's wording: the board-limit and room-conflict errors explain themselves. */
function interviewStartErrorMessage(err: unknown): string {
  return err instanceof Error &&
    (err.name === 'InterviewRoomConflictError' || err.name === 'InterviewBoardLimitError')
    ? err.message
    : 'The room could not start. Check the connection and try again.';
}

/** Interview session commands — only offered while canvas chrome publishes the controls. */
export function buildInterviewCommands(
  interview: CanvasInterviewControls | null,
  onError?: (message: string) => void,
): CommandPaletteCommand[] {
  if (!interview) return [];
  const commands: CommandPaletteCommand[] = [];
  if (!interview.hasSession) {
    commands.push({
      id: 'interview:start',
      label: 'Start interview session',
      hint: 'interview',
      keywords: ['collab', 'room', 'host', 'whiteboard'],
      // Creating a session is what the kill switch closes; the rest of these
      // commands (invite, timer, lock, end) act on a session that already
      // exists and stay reachable so a live board can be wound down.
      flags: ['interview'],
      run: () => {
        // The palette has closed by now, so a refused start (board limit, room
        // conflict, network) would otherwise fail without a word.
        void Promise.resolve(interview.start()).catch((err: unknown) =>
          onError?.(interviewStartErrorMessage(err)),
        );
      },
    });
  }
  if (interview.hasSession && interview.isHost) {
    commands.push({
      id: 'interview:invite',
      label: 'Copy interview invite link',
      hint: 'interview',
      keywords: ['guest', 'share', 'url', 'candidate'],
      run: () => {
        void interview.copyInvite();
      },
    });
  }
  if (interview.hasSession && interview.isHost) {
    commands.push(
      {
        id: 'interview:timer',
        label: interview.timerRunning ? 'Pause timer' : 'Start timer',
        hint: 'interview',
        keywords: ['clock', 'countdown', 'stopwatch'],
        run: () => interview.toggleTimer(),
      },
      {
        id: 'interview:timer-reset',
        label: 'Reset timer',
        hint: 'interview',
        keywords: ['clock', 'countdown', 'restart'],
        run: () => interview.resetTimer(),
      },
      {
        id: 'interview:lock',
        label: interview.locked ? 'Unlock board' : 'Lock board',
        hint: 'interview',
        keywords: ['freeze', 'read only', 'candidate'],
        run: () => interview.toggleLock(),
      },
    );
    if (interview.toggleFollow) {
      commands.push({
        id: 'interview:follow',
        label: interview.following ? 'Stop follow me' : 'Follow me',
        hint: 'interview',
        keywords: ['viewport', 'mirror', 'candidate'],
        run: () => interview.toggleFollow?.(),
      });
    }
    if (interview.toggleRecord) {
      commands.push({
        id: 'interview:record',
        label: interview.recording ? 'Stop timeline recording' : 'Record timeline',
        hint: 'interview',
        keywords: ['beats', 'marker', 'timeline'],
        run: () => interview.toggleRecord?.(),
      });
    }
    if (interview.toggleStage) {
      commands.push({
        id: 'interview:stage',
        label: interview.stageMode ? 'Exit stage mode' : 'Stage mode',
        hint: 'interview',
        keywords: ['candidate', 'clean', 'fullscreen'],
        run: () => interview.toggleStage?.(),
      });
    }
  }
  if (interview.hasSession && interview.isHost) {
    commands.push({
      id: 'interview:end',
      label: 'End interview',
      hint: 'interview',
      keywords: ['leave', 'stop', 'session', 'finish'],
      run: () => interview.end(),
    });
  }
  return commands;
}

export function parseCommandSelectionKey(key: string): CommandSelectionKey | null {
  return key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End' ? key : null;
}
