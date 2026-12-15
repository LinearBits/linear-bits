import { describe, expect, it } from 'vitest';
import type { LayoutEntry } from '@/store/canvas-layout';
import {
  migrateLayouts,
  migrateVisualizeLayoutEntry,
  remapAliasedLayoutNodes,
} from './layoutMigration';

const pos = { x: 0, y: 0 };

describe('remapAliasedLayoutNodes', () => {
  it('remaps a badges node into mastery (Progress) and marks badges removed', () => {
    const entry: LayoutEntry = {
      nodes: { badges: { position: pos, width: 320 } },
      removed: [],
    };
    const out = remapAliasedLayoutNodes(entry);
    expect(out.nodes.badges).toBeUndefined();
    expect(out.nodes.mastery).toEqual({ position: pos, width: 320 });
    expect(out.removed).toContain('badges');
  });

  it('drops a badges node when a mastery node already exists', () => {
    const entry: LayoutEntry = {
      nodes: { mastery: { position: pos, width: 300 }, badges: { position: pos, width: 320 } },
      removed: [],
    };
    const out = remapAliasedLayoutNodes(entry);
    expect(out.nodes.badges).toBeUndefined();
    expect(out.nodes.mastery!.width).toBe(300); // existing mastery wins
    expect(out.removed).toContain('badges');
  });

  it('folds absorbed kinds onto their canonical panels and marks the aliased ids removed', () => {
    const entry: LayoutEntry = {
      nodes: {
        recall: { position: pos, width: 400 },
        badges: { position: pos },
        cheatsheet: { position: pos },
      },
      removed: ['reassemble'],
    };
    const out = remapAliasedLayoutNodes(entry);
    expect(out.nodes.recall).toBeUndefined();
    expect(out.nodes.build).toEqual({ position: pos, width: 400 });
    expect(out.nodes.badges).toBeUndefined();
    expect(out.nodes.mastery).toEqual({ position: pos });
    expect(out.nodes.cheatsheet).toBeUndefined();
    expect(out.nodes.pattern).toEqual({ position: pos });
    expect(out.removed).toEqual(
      expect.arrayContaining(['reassemble', 'recall', 'badges', 'cheatsheet']),
    );
  });
});

describe('migrateVisualizeLayoutEntry', () => {
  it('remaps a watch node onto the merged Inspector (diff) and marks it removed', () => {
    const entry: LayoutEntry = { nodes: { watch: { position: pos, width: 300 } }, removed: [] };
    const out = migrateVisualizeLayoutEntry(entry);
    expect(out.nodes.watch).toBeUndefined();
    expect(out.nodes.diff).toEqual({ position: pos, width: 300 });
    expect(out.removed).toContain('watch');
  });

  it('remaps a sidebar-only replay node onto diff BEFORE the dock-only strip drops it', () => {
    // replay is sidebar-only: without the pre-strip remap it would be deleted before
    // it could migrate, dropping the node from a saved board.
    const entry: LayoutEntry = { nodes: { replay: { position: pos, width: 280 } }, removed: [] };
    const out = migrateVisualizeLayoutEntry(entry);
    expect(out.nodes.replay).toBeUndefined();
    expect(out.nodes.diff).toEqual({ position: pos, width: 280 });
    expect(out.removed).toContain('replay');
  });

  it('keeps an existing diff node when a watch/replay node is present', () => {
    const entry: LayoutEntry = {
      nodes: {
        diff: { position: pos, width: 400 },
        watch: { position: pos, width: 300 },
        replay: { position: pos, width: 280 },
      },
      removed: [],
    };
    const out = migrateVisualizeLayoutEntry(entry);
    expect(out.nodes.diff!.width).toBe(400); // existing diff wins
    expect(out.nodes.watch).toBeUndefined();
    expect(out.nodes.replay).toBeUndefined();
    expect(out.removed).toContain('watch');
    expect(out.removed).toContain('replay');
  });

  it('keeps problem, viz, and code as canvas nodes', () => {
    const entry: LayoutEntry = {
      nodes: {
        problem: { position: { x: 0, y: 10 }, width: 400 },
        viz: { position: { x: 420, y: 0 }, width: 720 },
        code: { position: { x: 1160, y: 0 }, width: 500 },
      },
      removed: [],
    };
    const out = migrateVisualizeLayoutEntry(entry);
    expect(out.nodes.problem?.width).toBe(400);
    expect(out.nodes.viz?.width).toBe(720);
    expect(out.nodes.code?.width).toBe(500);
  });
});

describe('migrateLayouts', () => {
  it('remaps aliased kinds on learn keys', () => {
    const stored: Record<string, LayoutEntry> = {
      'two-sum:learn': { nodes: { badges: { position: pos } }, removed: [] },
    };
    const learn = migrateLayouts(stored)['two-sum:learn']!;
    expect(learn.nodes.badges).toBeUndefined();
    expect(learn.nodes.mastery).toEqual({ position: pos });
  });

  it('strips persisted heights while preserving positions and widths', () => {
    const stored: Record<string, LayoutEntry> = {
      'two-sum:visualize': {
        nodes: { viz: { position: { x: 5, y: 6 }, width: 700, height: 400 } },
        removed: [],
      },
    };
    const out = migrateLayouts(stored);
    const viz = out['two-sum:visualize']!.nodes.viz!;
    expect(viz.height).toBeUndefined();
    expect(viz.width).toBe(700);
    expect(viz.position).toEqual({ x: 5, y: 6 });
  });

  it('keeps the height of snapFill panels, which never size to content', () => {
    const stored: Record<string, LayoutEntry> = {
      'two-sum:visualize': {
        nodes: { viz: { position: { x: 5, y: 6 }, width: 700, height: 400, snapFill: true } },
        removed: [],
      },
    };
    expect(migrateLayouts(stored)['two-sum:visualize']!.nodes.viz!.height).toBe(400);
  });
});
