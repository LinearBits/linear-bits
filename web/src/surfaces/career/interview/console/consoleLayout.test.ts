import { describe, expect, it } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { LIVE_CHANNELS } from '@/lib/canvas/consoleChannels';
import { CONSOLE_STACK_Y, layoutConsolePanels, reorderedColumnIds } from './consoleLayout';

const kinds = [
  'whiteboard',
  'collab-code',
  'workbench',
  'notes',
  'interview-session',
  'interview-evaluation',
];

function node(kind: string): PanelFlowNode {
  return {
    id: kind,
    type: 'panel',
    position: { x: 0, y: 0 },
    data: { kind, title: kind, runState: 'paused' },
  };
}

function visibleLaidOut(rect: { width: number; height: number }) {
  return layoutConsolePanels(kinds.map(node), rect).filter((n) => !n.hidden);
}

describe('console layout', () => {
  it('keeps host-op channels in rack order after the core canvas tools', () => {
    expect(LIVE_CHANNELS.map((c) => c.kind)).toEqual([
      'workbench',
      'collab-code',
      'whiteboard',
      'notes',
      'interview-session',
      'interview-evaluation',
    ]);
  });

  it('tiles all interview nodes inside a wide canvas', () => {
    const laidOut = visibleLaidOut({ width: 1600, height: 720 });
    expect(laidOut).toHaveLength(kinds.length);
    for (const n of laidOut) {
      expect(n.data.snapFill).toBe(true);
      expect(n.position.x).toBeGreaterThanOrEqual(0);
      expect(n.position.y).toBeGreaterThanOrEqual(0);
      expect(n.position.x + (n.width ?? 0)).toBeLessThanOrEqual(1600);
      expect(n.height ?? 0).toBeGreaterThan(0);
    }
    const code = laidOut.find((n) => n.data.kind === 'collab-code')!;
    const board = laidOut.find((n) => n.data.kind === 'whiteboard')!;
    const notes = laidOut.find((n) => n.data.kind === 'notes')!;
    const sessionNode = laidOut.find((n) => n.data.kind === 'interview-session')!;
    expect(board.width ?? 0).toBeGreaterThanOrEqual(code.width ?? 0);
    expect(board.height ?? 0).toBeGreaterThan(notes.height ?? 0);
    expect(code.width ?? 0).toBeGreaterThan(sessionNode.width ?? 0);
  });

  it.each(['auto', 'code', 'board', 'split', 'prep'] as const)(
    'gives the drawing surface the entire column in %s mode',
    (preset) => {
      const rect = { width: 1600, height: 720 };
      const nodes =
        preset === 'prep' ? [...kinds, 'prep-brief', 'prep-agenda'].map(node) : kinds.map(node);
      const visible = layoutConsolePanels(nodes, rect, preset).filter((n) => !n.hidden);
      const drawing = visible.find((n) => n.data.kind === 'whiteboard')!;
      expect(drawing.position.y).toBe(8);
      expect(drawing.height).toBe(rect.height - 16);
      expect(
        visible.filter((n) => n.id !== drawing.id && n.position.x === drawing.position.x),
      ).toEqual([]);
    },
  );

  it('keeps drawing and code full-height, scrolling horizontally when they need more width', () => {
    const laptop = visibleLaidOut({ width: 1180, height: 620 });
    const drawing = laptop.find((n) => n.data.kind === 'whiteboard')!;
    const code = laptop.find((n) => n.data.kind === 'collab-code')!;
    expect(drawing.height).toBe(604);
    expect(code.height).toBe(604);
    expect(drawing.width).toBeGreaterThanOrEqual(560);
    expect(code.width).toBeGreaterThanOrEqual(420);
    for (const width of [760, 480, 390]) {
      const visible = visibleLaidOut({ width, height: 620 });
      const board = visible.find((n) => n.data.kind === 'whiteboard')!;
      const editor = visible.find((n) => n.data.kind === 'collab-code')!;
      expect(board.width).toBeGreaterThanOrEqual(Math.min(560, width - 16));
      expect(editor.width).toBeGreaterThanOrEqual(Math.min(420, width - 16));
      expect(board.height).toBe(604);
      expect(editor.height).toBe(604);
      expect(editor.position.x).toBeGreaterThan(board.position.x + (board.width ?? 0));
      expect(Math.max(...visible.map((n) => n.position.x + (n.width ?? 0)))).toBeGreaterThan(width);
    }
  });

  it('lifts study-board notes out of the grid so drawing and code share the width', () => {
    const laid = layoutConsolePanels(
      ['whiteboard', 'notes', 'collab-code'].map(node),
      { width: 1180, height: 700 },
      'auto',
      { floatNotes: true },
    );
    const notes = laid.find((n) => n.data.kind === 'notes')!;
    expect(notes.hidden).toBe(true);
    const visible = laid.filter((n) => !n.hidden);
    expect(visible.map((n) => n.data.kind).sort()).toEqual(['collab-code', 'whiteboard']);
    const drawing = visible.find((n) => n.data.kind === 'whiteboard')!;
    const code = visible.find((n) => n.data.kind === 'collab-code')!;
    expect(drawing.position).toEqual({ x: 8, y: 8 });
    expect(drawing.height).toBe(684);
    expect(code.position.y).toBe(8);
    expect(code.height).toBe(684);
    expect(code.position.x).toBeGreaterThan(drawing.position.x + (drawing.width ?? 0));
    expect(code.position.x + (code.width ?? 0)).toBeLessThanOrEqual(1180);
  });

  it('makes drawing the full column on a peer study board', () => {
    const visible = layoutConsolePanels(['whiteboard', 'notes', 'collab-code'].map(node), {
      width: 1180,
      height: 700,
    }).filter((n) => !n.hidden);
    const drawing = visible.find((n) => n.data.kind === 'whiteboard')!;
    expect(drawing.position).toEqual({ x: 8, y: 8 });
    expect(drawing.height).toBe(684);
    expect(visible.every((n) => n.id === drawing.id || n.position.x > drawing.position.x)).toBe(
      true,
    );
  });

  it('gives each added drawing panel its own full-height column', () => {
    const secondDrawing = { ...node('whiteboard'), id: 'whiteboard-2' };
    const visible = layoutConsolePanels([...kinds.map(node), secondDrawing], {
      width: 1600,
      height: 720,
    }).filter((n) => !n.hidden);
    const drawings = visible.filter((n) => n.data.kind === 'whiteboard');
    expect(drawings).toHaveLength(2);
    expect(drawings[0]!.position.x).toBe(8);
    expect(drawings[1]!.position.x).toBeGreaterThan(drawings[0]!.position.x);
    expect(drawings.every((n) => n.position.y === 8 && n.height === 704)).toBe(true);
    expect(
      visible.some(
        (n) =>
          n.data.kind !== 'whiteboard' &&
          drawings.some((drawing) => drawing.position.x === n.position.x),
      ),
    ).toBe(false);
  });

  it('never starves a low-weight card below the height its body needs', () => {
    // `notes` carries the lowest row weight in the table and shares a column
    // with a much heavier card; by weight alone it landed at ~100px with its
    // editor and footer cut off, so height is handed out floor-first.
    const laidOut = visibleLaidOut({ width: 1600, height: 720 });
    const notes = laidOut.find((n) => n.data.kind === 'notes')!;
    expect(notes.height ?? 0).toBeGreaterThanOrEqual(188);
    // Weight still shapes what is left over.
    const board = laidOut.find((n) => n.data.kind === 'whiteboard')!;
    expect(board.height ?? 0).toBeGreaterThan(notes.height ?? 0);
  });

  it('still lays out legacy individual host-op nodes as grouped utilities', () => {
    const legacy = [
      'whiteboard',
      'collab-code',
      'notes',
      'interview-room',
      'interview-timeline',
      'interview-scorecard',
      'interview-export',
      'interview-recap',
    ].map(node);
    const laidOut = layoutConsolePanels(legacy, { width: 1600, height: 720 }).filter(
      (n) => !n.hidden,
    );
    expect(laidOut).toHaveLength(legacy.length);
    expect(Math.max(...laidOut.map((n) => n.position.x + (n.width ?? 0)))).toBeLessThanOrEqual(
      1600,
    );
  });

  it('keeps utility panels readable without stacking them into drawing or code', () => {
    const laidOut = visibleLaidOut({ width: 1180, height: 620 });
    expect(laidOut.every((n) => (n.width ?? 0) >= 160)).toBe(true);
    const board = laidOut.find((n) => n.data.kind === 'whiteboard')!;
    const code = laidOut.find((n) => n.data.kind === 'collab-code')!;
    const notes = laidOut.find((n) => n.data.kind === 'notes')!;
    expect(notes.position.x).toBeGreaterThan(code.position.x + (code.width ?? 0));
    expect(board.height ?? 0).toBeGreaterThan(notes.height ?? 0);
  });

  it('keeps core panes full height and stacks supporting panes in a short viewport', () => {
    const laidOut = visibleLaidOut({ width: 760, height: 560 });
    expect(Math.max(...laidOut.map((n) => n.position.x + (n.width ?? 0)))).toBeGreaterThan(760);
    expect(Math.max(...laidOut.map((n) => n.position.y + (n.height ?? 0)))).toBeLessThanOrEqual(
      560,
    );
    expect(laidOut.find((n) => n.data.kind === 'whiteboard')?.height).toBe(544);
    expect(laidOut.find((n) => n.data.kind === 'collab-code')?.height).toBe(544);
    expect(laidOut.find((n) => n.data.kind === 'notes')?.height).toBeGreaterThanOrEqual(188);
    expect(laidOut.find((n) => n.data.kind === 'interview-session')?.height).toBeGreaterThanOrEqual(
      232,
    );
  });

  it.each([390, 760, 1180, 1600])(
    'keeps core panes separate and limits support overlap to a local stack at %ipx',
    (width) => {
      const rect = { width, height: 720 };
      for (const preset of ['auto', 'code', 'board', 'split', 'prep'] as const) {
        const source =
          preset === 'prep' ? [...kinds, 'prep-brief', 'prep-agenda'].map(node) : kinds.map(node);
        const visible = layoutConsolePanels(source, rect, preset).filter((n) => !n.hidden);
        for (const [index, panel] of visible.entries()) {
          expect(panel.position.x).toBeGreaterThanOrEqual(0);
          expect(panel.position.y).toBeGreaterThanOrEqual(0);
          expect(panel.width ?? 0).toBeGreaterThan(0);
          if (!panel.data.collapsed) expect(panel.height ?? 0).toBeGreaterThanOrEqual(156);
          if (panel.data.kind === 'whiteboard' || panel.data.kind === 'collab-code') {
            expect(panel.position.y).toBe(8);
            expect(panel.height).toBe(rect.height - 16);
          }
          for (const other of visible.slice(index + 1)) {
            const separated =
              panel.position.x + (panel.width ?? 0) <= other.position.x ||
              other.position.x + (other.width ?? 0) <= panel.position.x ||
              panel.position.y + (panel.height ?? 0) <= other.position.y ||
              other.position.y + (other.height ?? 0) <= panel.position.y;
            const supportStack =
              preset !== 'prep' &&
              !['whiteboard', 'collab-code'].includes(panel.data.kind ?? '') &&
              !['whiteboard', 'collab-code'].includes(other.data.kind ?? '') &&
              panel.position.y === CONSOLE_STACK_Y &&
              other.position.y === CONSOLE_STACK_Y &&
              panel.position.x === other.position.x &&
              panel.width === other.width &&
              panel.height === other.height;
            expect(separated || supportStack).toBe(true);
          }
        }
      }
    },
  );

  it('expands any visible panel to the full available canvas and restores the grid', () => {
    const base = kinds.map(node);
    const focused = base.map((candidate) =>
      candidate.data.kind === 'notes'
        ? { ...candidate, data: { ...candidate.data, maximized: true } }
        : candidate,
    );
    const rect = { width: 1280, height: 680 };
    const expanded = layoutConsolePanels(focused, rect);
    const notes = expanded.find((candidate) => candidate.data.kind === 'notes')!;
    expect(notes.hidden).toBe(false);
    expect(notes.position).toEqual({ x: 8, y: 8 });
    expect(notes.width).toBe(1264);
    expect(notes.height).toBe(664);
    expect(expanded.filter((candidate) => !candidate.hidden)).toHaveLength(1);

    const restored = layoutConsolePanels(
      focused.map((candidate) => ({
        ...candidate,
        data: { ...candidate.data, maximized: false },
      })),
      rect,
    );
    expect(restored.filter((candidate) => !candidate.hidden)).toHaveLength(kinds.length);
  });

  describe('reorderedColumnIds', () => {
    it('moves a panel above the target (insert before)', () => {
      expect(reorderedColumnIds(['a', 'b', 'c'], 'c', 'a', false)).toEqual(['c', 'a', 'b']);
    });
    it('moves a panel below the target (insert after)', () => {
      expect(reorderedColumnIds(['a', 'b', 'c'], 'a', 'b', true)).toEqual(['b', 'a', 'c']);
    });
    it('appends the dragged panel when the target is gone', () => {
      expect(reorderedColumnIds(['a', 'b', 'c'], 'a', 'missing', false)).toEqual(['b', 'c', 'a']);
    });
    it('inserts a dragged panel that had been pulled out of the column', () => {
      expect(reorderedColumnIds(['a', 'b'], 'x', 'a', true)).toEqual(['a', 'x', 'b']);
    });
  });

  it('reorders panels within a column by explicit dockOrder', () => {
    const base = ['whiteboard', 'collab-code', 'interview-session', 'interview-evaluation'].map(
      node,
    );
    const rect = { width: 1400, height: 720 };
    const before = layoutConsolePanels(base, rect).filter((n) => !n.hidden);
    const evalBefore = before.find((n) => n.data.kind === 'interview-evaluation')!;
    const sessBefore = before.find((n) => n.data.kind === 'interview-session')!;
    // Both host-op nodes share the right column (aligned left edges).
    expect(Math.abs(evalBefore.position.x - sessBefore.position.x)).toBeLessThan(6);
    // Template order: evaluation tiles above session.
    expect(evalBefore.position.y).toBeLessThan(sessBefore.position.y);

    // Dragging session above evaluation records dockOrder (tagged with the
    // preset it happened in) — the tiler honors it for that preset.
    const reordered = base.map((n) =>
      n.data.kind === 'interview-session'
        ? { ...n, data: { ...n.data, dockOrder: 0, dockPreset: 'auto' } }
        : n.data.kind === 'interview-evaluation'
          ? { ...n, data: { ...n.data, dockOrder: 1, dockPreset: 'auto' } }
          : n,
    );
    const after = layoutConsolePanels(reordered, rect).filter((n) => !n.hidden);
    const evalAfter = after.find((n) => n.data.kind === 'interview-evaluation')!;
    const sessAfter = after.find((n) => n.data.kind === 'interview-session')!;
    expect(sessAfter.position.y).toBeLessThan(evalAfter.position.y);

    // A reorder tagged for a different preset must NOT leak — under 'code' (which
    // groups eval+session in one column too) the 'auto'-scoped dockOrder is
    // ignored and template order is restored.
    const codeAfter = layoutConsolePanels(reordered, rect, 'code').filter((n) => !n.hidden);
    const evalCode = codeAfter.find((n) => n.data.kind === 'interview-evaluation')!;
    const sessCode = codeAfter.find((n) => n.data.kind === 'interview-session')!;
    expect(evalCode.position.y).toBeLessThan(sessCode.position.y);
  });

  it("tiles the setup board with the 'prep' preset — every card placed, nothing overlapping", () => {
    const prepKinds = ['prep-brief', 'prep-agenda', 'interview-session'];
    const laidOut = layoutConsolePanels(
      prepKinds.map(node),
      { width: 1440, height: 760 },
      'prep',
    ).filter((n) => !n.hidden);
    expect(laidOut).toHaveLength(prepKinds.length);
    // Three cards, three full-height columns, left to right in reading order.
    expect([...laidOut].sort((a, b) => a.position.x - b.position.x).map((n) => n.id)).toEqual(
      prepKinds,
    );
    for (const n of laidOut) {
      expect(n.data.snapFill).toBe(true);
      expect(n.position.y).toBe(8);
      expect(n.height).toBe(744);
      expect(n.position.x + (n.width ?? 0)).toBeLessThanOrEqual(1440);
    }
    // A late-added live channel (Board for question placement) still docks.
    const withBoard = layoutConsolePanels(
      [...prepKinds, 'whiteboard'].map(node),
      { width: 1440, height: 760 },
      'prep',
    ).filter((n) => !n.hidden);
    expect(withBoard).toHaveLength(prepKinds.length + 1);
    expect(withBoard.find((n) => n.id === 'whiteboard')?.height).toBe(744);
    expect(Math.max(...withBoard.map((n) => n.position.x + (n.width ?? 0)))).toBeLessThanOrEqual(
      1440,
    );
  });

  it('hides the merged setup sections a pre-merge board still carries', () => {
    const legacy = [
      'prep-brief',
      'prep-loop',
      'prep-agenda',
      'prep-questions',
      'prep-defaults',
      'interview-session',
    ].map(node);
    const out = layoutConsolePanels(legacy, { width: 1440, height: 760 }, 'prep');
    expect(
      out
        .filter((n) => !n.hidden)
        .map((n) => n.id)
        .sort(),
    ).toEqual(['interview-session', 'prep-agenda', 'prep-brief']);
    for (const id of ['prep-loop', 'prep-questions', 'prep-defaults']) {
      expect(out.find((n) => n.id === id)?.hidden).toBe(true);
    }
  });

  describe('cross-column docking (dockWith)', () => {
    const prep = ['prep-brief', 'prep-agenda', 'interview-session'];
    const rect = { width: 1440, height: 760 };

    it('moves a panel into the column of the card it was dropped beside', () => {
      const nodes = prep.map(node).map((n) =>
        n.id === 'interview-session'
          ? {
              ...n,
              data: { ...n.data, dockWith: 'prep-brief', dockPreset: 'prep', dockOrder: 1 },
            }
          : n.id === 'prep-brief'
            ? { ...n, data: { ...n.data, dockOrder: 0, dockPreset: 'prep' } }
            : n,
      );
      const visible = layoutConsolePanels(nodes, rect, 'prep').filter((n) => !n.hidden);
      const brief = visible.find((n) => n.id === 'prep-brief')!;
      const launch = visible.find((n) => n.id === 'interview-session')!;
      const plan = visible.find((n) => n.id === 'prep-agenda')!;
      expect(launch.position.x).toBe(brief.position.x);
      expect(launch.position.y).toBeGreaterThan(brief.position.y);
      // The emptied column is gone: Plan takes the remaining width.
      expect(plan.position.x).toBeGreaterThan(brief.position.x);
      expect(plan.position.x + (plan.width ?? 0)).toBeCloseTo(rect.width - 8, 0);
    });

    it('ignores a move recorded under another preset', () => {
      const nodes = prep
        .map(node)
        .map((n) =>
          n.id === 'interview-session'
            ? { ...n, data: { ...n.data, dockWith: 'prep-brief', dockPreset: 'auto' } }
            : n,
        );
      const visible = layoutConsolePanels(nodes, rect, 'prep').filter((n) => !n.hidden);
      const xs = new Set(visible.map((n) => n.position.x));
      expect(xs.size).toBe(3);
    });

    it('never moves anything into or out of a drawing or code column', () => {
      const nodes = kinds
        .map(node)
        .map((n) =>
          n.id === 'notes'
            ? { ...n, data: { ...n.data, dockWith: 'whiteboard', dockPreset: 'auto' } }
            : n.id === 'collab-code'
              ? { ...n, data: { ...n.data, dockWith: 'notes', dockPreset: 'auto' } }
              : n,
        );
      const visible = layoutConsolePanels(nodes, { width: 1600, height: 720 }).filter(
        (n) => !n.hidden,
      );
      const board = visible.find((n) => n.id === 'whiteboard')!;
      const code = visible.find((n) => n.id === 'collab-code')!;
      expect(visible.filter((n) => n.position.x === board.position.x)).toHaveLength(1);
      expect(visible.filter((n) => n.position.x === code.position.x)).toHaveLength(1);
      expect(code.height).toBe(704);
    });
  });

  describe('gutter spans (dockSpan)', () => {
    const prep = ['prep-brief', 'prep-agenda', 'interview-session'];
    const rect = { width: 1440, height: 760 };
    const withSpans = (spans: Record<string, number>, preset = 'prep'): PanelFlowNode[] =>
      prep.map(node).map((n) => {
        const span = spans[n.id];
        return span != null
          ? { ...n, data: { ...n.data, dockSpan: span, dockSpanPreset: preset } }
          : n;
      });

    it('sizes columns in proportion to their dragged spans', () => {
      const visible = layoutConsolePanels(
        withSpans({ 'prep-brief': 700, 'prep-agenda': 350, 'interview-session': 350 }),
        rect,
        'prep',
      ).filter((n) => !n.hidden);
      const brief = visible.find((n) => n.id === 'prep-brief')!;
      const plan = visible.find((n) => n.id === 'prep-agenda')!;
      const launch = visible.find((n) => n.id === 'interview-session')!;
      expect(brief.width! / plan.width!).toBeCloseTo(2, 1);
      expect(plan.width).toBe(launch.width);
    });

    it('never lets a span squeeze a column under its floor', () => {
      const visible = layoutConsolePanels(
        withSpans({ 'prep-brief': 1200, 'prep-agenda': 40, 'interview-session': 160 }),
        rect,
        'prep',
      ).filter((n) => !n.hidden);
      // Setup cards floor at 320px, the launch card at 300px.
      for (const n of visible) {
        expect(n.width ?? 0).toBeGreaterThanOrEqual(n.id === 'interview-session' ? 300 : 320);
      }
    });

    it('gives a column without a span the average share, and ignores other presets', () => {
      const partial = layoutConsolePanels(
        withSpans({ 'prep-brief': 400, 'prep-agenda': 400 }),
        rect,
        'prep',
      ).filter((n) => !n.hidden);
      const widths = partial.map((n) => n.width);
      expect(new Set(widths).size).toBe(1);
      const foreign = layoutConsolePanels(withSpans({ 'prep-brief': 1000 }, 'auto'), rect, 'prep');
      const template = layoutConsolePanels(prep.map(node), rect, 'prep');
      expect(foreign.map((n) => n.width)).toEqual(template.map((n) => n.width));
    });
  });

  describe('prep focus lanes', () => {
    const prepKinds = ['prep-brief', 'prep-agenda', 'interview-session', 'whiteboard'];
    const layout = (prepFocus: 'setup' | 'content' | 'launch' | 'all') =>
      layoutConsolePanels(prepKinds.map(node), { width: 1440, height: 760 }, 'prep', {
        prepFocus,
      });

    it('shows only the lane card, across the full width, and hides everything else', () => {
      const visible = layout('setup').filter((n) => !n.hidden);
      expect(visible.map((n) => n.id)).toEqual(['prep-brief']);
      expect(visible[0]!.width).toBe(1440 - 16);
    });

    it('the launch lane shows the launch card (room access lives inside it)', () => {
      const visible = layout('launch').filter((n) => !n.hidden);
      expect(visible.map((n) => n.id)).toEqual(['interview-session']);
    });

    it('`all` keeps the full form grid including late-added live channels', () => {
      const visible = layout('all').filter((n) => !n.hidden);
      expect(visible).toHaveLength(prepKinds.length);
    });

    it('never writes visibility into node data — hiding is per-layout only', () => {
      for (const n of layout('content')) {
        expect((n.data as { unplugged?: boolean }).unplugged).toBeUndefined();
      }
    });

    it('renders lane cards expanded even when seeded collapsed', () => {
      const nodes = prepKinds
        .map(node)
        .map((n) =>
          n.id === 'interview-session' ? { ...n, data: { ...n.data, collapsed: true } } : n,
        );
      const visible = layoutConsolePanels(nodes, { width: 1440, height: 760 }, 'prep', {
        prepFocus: 'launch',
      }).filter((n) => !n.hidden);
      const launch = visible.find((n) => n.id === 'interview-session');
      expect(launch).toBeDefined();
      // Far taller than the 28px collapsed header row.
      expect(launch!.height ?? 0).toBeGreaterThan(200);
    });

    it('still recomputes hidden flags when the focused lane has nothing plugged', () => {
      const nodes = prepKinds
        .map(node)
        .map((n) => (n.id === 'prep-brief' ? { ...n, data: { ...n.data, unplugged: true } } : n));
      const out = layoutConsolePanels(nodes, { width: 1440, height: 760 }, 'prep', {
        prepFocus: 'setup',
      });
      // Every channel is hidden: the lane's card is muted, the rest are out of lane.
      expect(out.filter((n) => !n.hidden)).toHaveLength(0);
    });

    it('is inert outside the prep preset', () => {
      const visible = layoutConsolePanels(kinds.map(node), { width: 1440, height: 760 }, 'auto', {
        prepFocus: 'setup',
      }).filter((n) => !n.hidden);
      expect(visible).toHaveLength(kinds.length);
    });
  });
});
