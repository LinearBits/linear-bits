import { describe, expect, it, vi } from 'vitest';
import { parseSearchTerms, scoreDocument } from '@/lib/search';
import type { CanvasInterviewControls } from '@/store/workspace';
import {
  buildInterviewCommands,
  buildOpenProblemCommand,
  commandToSearchDoc,
  resolveCommandSelection,
  type CommandPaletteCommand,
} from './commandPaletteModel';

function matches(command: CommandPaletteCommand, query: string): boolean {
  return scoreDocument(commandToSearchDoc(command), parseSearchTerms(query)) > 0;
}

describe('commandToSearchDoc', () => {
  it('scores panel and effect commands into their own kinds', () => {
    const run = () => {};
    expect(commandToSearchDoc({ id: 'panel:stack', label: 'Add panel: Stack', run }).kind).toBe(
      'panel',
    );
    expect(commandToSearchDoc({ id: 'effect:glow', label: 'Add effect: Glow', run }).kind).toBe(
      'effect',
    );
    expect(commandToSearchDoc({ id: 'settings', label: 'Open settings', run }).kind).toBe('action');
  });

  it('carries hint and keywords as searchable fields', () => {
    const doc = commandToSearchDoc({
      id: 'palette',
      label: 'Enable color-blind palette',
      hint: 'action',
      keywords: ['colorblind'],
      run: () => {},
    });
    expect(doc).toEqual({
      kind: 'action',
      id: 'palette',
      title: 'Enable color-blind palette',
      subtitle: 'action',
      keywords: ['colorblind'],
    });
  });

  // `scoreDocument` caches its field blob on the document object, so a fresh
  // document per recompute never hits that cache.
  it('returns the same document for the same command object', () => {
    const command: CommandPaletteCommand = { id: 'share', label: 'Copy share link', run: () => {} };
    expect(commandToSearchDoc(command)).toBe(commandToSearchDoc(command));
    expect(commandToSearchDoc({ ...command })).not.toBe(commandToSearchDoc(command));
  });
});

describe('buildOpenProblemCommand', () => {
  it('adds catalog metadata to searchable problem keywords', () => {
    const command = buildOpenProblemCommand(
      {
        id: 'two-sum',
        kind: 'problem',
        pluginId: 'two-sum-plugin',
        title: 'Two Sum',
        summary: 'Find a pair of numbers',
        difficulty: 'Easy',
        tags: ['hash-map', 'arrays'],
        source: { label: 'Practice library', url: 'https://example.com' },
        status: 'todo',
        prereqs: [],
        courseId: 'data-structures',
        topicId: 'arrays',
        curriculumRole: 'practice',
        requiredForCompletion: true,
        skillIds: ['arrays'],
        learningObjectives: ['Solve Two Sum.'],
        contentVersion: 'v1',
      },
      () => {},
    );

    expect(command.keywords).toEqual([
      'two-sum',
      'two-sum-plugin',
      'Find a pair of numbers',
      'data-structures',
      'arrays',
      'Practice library',
      'hash-map',
    ]);
    expect(matches(command, 'practice hash')).toBe(true);
    expect(matches(command, 'datastructures')).toBe(true);
  });
});

describe('resolveCommandSelection', () => {
  it('wraps through the command list', () => {
    expect(resolveCommandSelection(0, 3, 'ArrowUp')).toBe(2);
    expect(resolveCommandSelection(2, 3, 'ArrowDown')).toBe(0);
  });

  it('jumps to the first and last commands', () => {
    expect(resolveCommandSelection(2, 4, 'Home')).toBe(0);
    expect(resolveCommandSelection(0, 4, 'End')).toBe(3);
  });

  it('clamps stale selection indexes before moving', () => {
    expect(resolveCommandSelection(8, 3, 'ArrowDown')).toBe(0);
    expect(resolveCommandSelection(-3, 3, 'ArrowUp')).toBe(2);
  });

  it('stays at zero for an empty command list', () => {
    expect(resolveCommandSelection(4, 0, 'ArrowDown')).toBe(0);
  });
});

describe('buildInterviewCommands', () => {
  function controls(overrides: Partial<CanvasInterviewControls> = {}): CanvasInterviewControls {
    return {
      hasSession: false,
      isHost: false,
      sessionActive: false,
      timerRunning: false,
      locked: false,
      start: vi.fn(async () => undefined),
      copyInvite: vi.fn(),
      toggleTimer: vi.fn(),
      resetTimer: vi.fn(),
      toggleLock: vi.fn(),
      end: vi.fn(),
      ...overrides,
    };
  }

  it('returns no commands when the interview contract is absent', () => {
    expect(buildInterviewCommands(null)).toEqual([]);
  });

  it('offers only start before a session exists (timer/lock are host-in-session only)', () => {
    const ids = buildInterviewCommands(controls()).map((command) => command.id);
    expect(ids).toEqual(['interview:start']);
  });

  it('offers invite, timer, lock, follow, record, stage and end to the host of a live session', () => {
    const ids = buildInterviewCommands(
      controls({
        hasSession: true,
        isHost: true,
        toggleFollow: vi.fn(),
        toggleRecord: vi.fn(),
        toggleStage: vi.fn(),
      }),
    ).map((command) => command.id);
    expect(ids).toEqual([
      'interview:invite',
      'interview:timer',
      'interview:timer-reset',
      'interview:lock',
      'interview:follow',
      'interview:record',
      'interview:stage',
      'interview:end',
    ]);
  });

  it('hides all host-only commands from guests in a session', () => {
    const ids = buildInterviewCommands(controls({ hasSession: true, isHost: false })).map(
      (command) => command.id,
    );
    expect(ids).toEqual([]);
  });

  it('reflects timer and lock state in the labels (host in session)', () => {
    const idle = buildInterviewCommands(controls({ hasSession: true, isHost: true }));
    expect(idle.find((command) => command.id === 'interview:timer')?.label).toBe('Start timer');
    expect(idle.find((command) => command.id === 'interview:lock')?.label).toBe('Lock board');

    const busy = buildInterviewCommands(
      controls({ hasSession: true, isHost: true, timerRunning: true, locked: true }),
    );
    expect(busy.find((command) => command.id === 'interview:timer')?.label).toBe('Pause timer');
    expect(busy.find((command) => command.id === 'interview:lock')?.label).toBe('Unlock board');
  });

  it('wires each command to its control callback', () => {
    const api = controls({ hasSession: true, isHost: true });
    const byId = new Map(buildInterviewCommands(api).map((command) => [command.id, command]));
    byId.get('interview:invite')?.run();
    byId.get('interview:timer')?.run();
    byId.get('interview:timer-reset')?.run();
    byId.get('interview:lock')?.run();
    byId.get('interview:end')?.run();
    expect(api.copyInvite).toHaveBeenCalledTimes(1);
    expect(api.toggleTimer).toHaveBeenCalledTimes(1);
    expect(api.resetTimer).toHaveBeenCalledTimes(1);
    expect(api.toggleLock).toHaveBeenCalledTimes(1);
    expect(api.end).toHaveBeenCalledTimes(1);

    const fresh = controls();
    buildInterviewCommands(fresh)
      .find((command) => command.id === 'interview:start')
      ?.run();
    expect(fresh.start).toHaveBeenCalledTimes(1);
  });

  it('reports a refused start instead of failing silently', async () => {
    const limit = Object.assign(new Error('You have reached your open board limit.'), {
      name: 'InterviewBoardLimitError',
    });
    const errors: string[] = [];
    const refused = controls({ start: vi.fn(async () => Promise.reject(limit)) });
    buildInterviewCommands(refused, (message) => errors.push(message))
      .find((command) => command.id === 'interview:start')
      ?.run();
    await vi.waitFor(() => expect(errors).toEqual(['You have reached your open board limit.']));

    const offline: string[] = [];
    const dropped = controls({ start: vi.fn(async () => Promise.reject(new TypeError('fetch'))) });
    buildInterviewCommands(dropped, (message) => offline.push(message))
      .find((command) => command.id === 'interview:start')
      ?.run();
    await vi.waitFor(() =>
      expect(offline).toEqual(['The room could not start. Check the connection and try again.']),
    );
  });
});
