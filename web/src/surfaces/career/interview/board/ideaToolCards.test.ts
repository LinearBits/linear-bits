/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaNote } from './ideaBoardDocument';
import {
  BOARD_TOOLS,
  hasToolCard,
  setToolsOnBoard,
  toolCardOf,
  toolCardPreset,
} from './ideaToolCards';

const card = (meta: Record<string, unknown>, kind = 'tool') =>
  ({ kind, meta }) as unknown as Pick<IdeaNote, 'kind' | 'meta'>;

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
});
afterEach(() => setToolsOnBoard([], runtime));

describe('tool cards', () => {
  it('only offers tools whose state the store shares as cards', () => {
    expect(BOARD_TOOLS.map((tool) => tool.id)).toEqual([
      'poker',
      'polls',
      'picker',
      'timer',
      'notes',
      'pulse',
      'retro',
    ]);
  });

  it('reads the hosted tool, falling back to Live Polls', () => {
    expect(toolCardOf(card({ tool: 'retro' })).id).toBe('retro');
    expect(toolCardOf(card({ tool: 'rubric' })).id).toBe('polls');
    expect(toolCardOf(card({})).id).toBe('polls');
  });

  it('builds a card at the tool’s size and colour', () => {
    const retro = BOARD_TOOLS.find((tool) => tool.id === 'retro')!;
    expect(toolCardPreset(retro)).toEqual({
      kind: 'tool',
      title: 'Retro board',
      color: 'rose',
      meta: { tool: 'retro' },
      width: 760,
      height: 560,
    });
  });

  it('tracks which tools are on the board', () => {
    setToolsOnBoard([card({ tool: 'timer' }), card({ tool: 'x' }, 'idea')], runtime);
    expect(hasToolCard('timer', runtime)).toBe(true);
    expect(hasToolCard('polls', runtime)).toBe(false);
  });
});
