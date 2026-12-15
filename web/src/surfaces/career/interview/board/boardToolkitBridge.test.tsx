/** @vitest-environment happy-dom */
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameRoomProvider, RoomCommsProvider } from '@/surfaces/collaboration/realtime';
import { NOTES_TOOL, type NotesState } from '../toolkit/notes/notesLogic';
import { POLLS_TOOL, type PollsState } from '../toolkit/polls/pollsLogic';
import { RETRO_TOOL, type RetroState } from '../toolkit/retro/retroLogic';
import { TIMER_TOOL, type TimerState } from '../toolkit/timer/timerLogic';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import { ToolkitStoreProvider, useToolkitTool } from '../toolkit/toolkitStore';
import { BoardToolkitBridge, sendBoardToToolkit } from './boardToolkitBridge';

const seen: {
  timer?: TimerState;
  notes?: NotesState;
  polls?: PollsState;
  retro?: RetroState;
} = {};

function Probe() {
  seen.timer = useToolkitTool(TIMER_TOOL).state;
  seen.notes = useToolkitTool(NOTES_TOOL).state;
  seen.polls = useToolkitTool(POLLS_TOOL).state;
  seen.retro = useToolkitTool(RETRO_TOOL).state;
  return null;
}

function Harness({ onOpenTool }: { onOpenTool: (tool: string) => void }) {
  return (
    <GameRoomProvider>
      <RoomCommsProvider>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardToolkitBridge onOpenTool={onOpenTool} />
          <Probe />
        </ToolkitStoreProvider>
      </RoomCommsProvider>
    </GameRoomProvider>
  );
}

afterEach(() => localStorage.clear());

describe('board → toolkit bridge', () => {
  it('reports when no bridge is listening', () => {
    expect(sendBoardToToolkit({ intents: [{ type: 'ask', text: 'Anyone?' }] })).toBe(false);
  });

  it('folds card intents into the timer, notes, polls and retro tools', () => {
    const onOpenTool = vi.fn();
    render(<Harness onOpenTool={onOpenTool} />);
    const stagesBefore = seen.timer!.stages.length;

    let handled = false;
    act(() => {
      handled = sendBoardToToolkit({
        intents: [
          { type: 'timebox', name: 'Discuss: caching', minutes: 5, start: true },
          { type: 'note', list: 'decisions', text: 'Use Redis: yes' },
          { type: 'ask', text: 'How would you scale writes?' },
          {
            type: 'poll',
            kind: 'custom',
            question: 'Which store?',
            options: ['Redis', 'Memcached'],
          },
          { type: 'retro-card', text: 'Pairing worked' },
          { type: 'retro-action', text: 'Write the ADR', ownerName: 'Ada' },
        ],
        open: 'polls',
      });
    });

    expect(handled).toBe(true);
    const timer = seen.timer!;
    expect(timer.stages).toHaveLength(stagesBefore + 1);
    expect(timer.stages[timer.idx]).toMatchObject({ name: 'Discuss: caching', minutes: 5 });
    expect(timer.running).toBe(true);
    expect(JSON.stringify(seen.notes)).toContain('Use Redis: yes');
    expect(JSON.stringify(seen.notes)).toContain('How would you scale writes?');
    const poll = seen.polls!.polls.find((item) => item.question === 'Which store?');
    expect(poll?.options.map((option) => option.label)).toEqual(['Redis', 'Memcached']);
    expect(seen.polls!.activeId).toBe(poll?.id);
    expect(seen.retro!.cards.some((item) => item.text === 'Pairing worked')).toBe(true);
    expect(JSON.stringify(seen.retro!)).toContain('Write the ADR');
    expect(onOpenTool).toHaveBeenCalledWith('polls');
  });

  it('fills template options for preset poll kinds', () => {
    render(<Harness onOpenTool={vi.fn()} />);
    act(() => {
      sendBoardToToolkit({ intents: [{ type: 'poll', kind: 'yesno', question: 'Ship it?' }] });
    });
    const poll = seen.polls!.polls.find((item) => item.question === 'Ship it?');
    expect(poll?.options.map((option) => option.label)).toEqual(['Yes', 'No', 'Unsure']);
  });

  it('replaces the timer stages with a plan and refuses timeboxes when full', () => {
    render(<Harness onOpenTool={vi.fn()} />);
    act(() => {
      sendBoardToToolkit({
        intents: [
          {
            type: 'timer-plan',
            stages: Array.from({ length: 14 }, (_, index) => ({
              name: `Card ${index + 1}`,
              minutes: 3,
            })),
          },
        ],
      });
    });
    expect(seen.timer!.stages.map((stage) => stage.name)).toEqual(
      Array.from({ length: 12 }, (_, index) => `Card ${index + 1}`),
    );
    expect(seen.timer!.idx).toBe(0);
    const onError = vi.fn();
    act(() => {
      sendBoardToToolkit({
        intents: [{ type: 'timebox', name: 'One more', minutes: 5, start: true }],
        onError,
      });
    });
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('full'));
    expect(seen.timer!.stages).toHaveLength(12);
    expect(seen.timer!.running).toBe(false);
  });
});
