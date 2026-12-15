import { describe, expect, it } from 'vitest';
import { ALL_GAMES } from '../registry';
import type { GameDef } from '../types';
import { buildHubLayout, HUB_CARD_H, HUB_CARD_W, hubCategory } from './hubLayout';

describe('buildHubLayout', () => {
  const layout = buildHubLayout(ALL_GAMES);

  it('places every registered game exactly once', () => {
    const ids = layout.games.map((n) => n.gameId).sort();
    expect(ids).toEqual(ALL_GAMES.map((g) => g.id).sort());
    expect(new Set(layout.games.map((n) => n.id)).size).toBe(ALL_GAMES.length);
  });

  it('creates one island label per populated category', () => {
    const categories = new Set(ALL_GAMES.map(hubCategory));
    expect(layout.islands.map((n) => n.category).sort()).toEqual([...categories].sort());
  });

  it('never overlaps two game cards', () => {
    for (let i = 0; i < layout.games.length; i++) {
      for (let j = i + 1; j < layout.games.length; j++) {
        const a = layout.games[i]!.position;
        const b = layout.games[j]!.position;
        const overlap = Math.abs(a.x - b.x) < HUB_CARD_W && Math.abs(a.y - b.y) < HUB_CARD_H;
        expect(overlap, `${layout.games[i]!.id} overlaps ${layout.games[j]!.id}`).toBe(false);
      }
    }
  });

  it('bounds contain every card', () => {
    const { bounds } = layout;
    for (const n of layout.games) {
      expect(n.position.x).toBeGreaterThanOrEqual(bounds.x);
      expect(n.position.y).toBeGreaterThanOrEqual(bounds.y);
      expect(n.position.x + HUB_CARD_W).toBeLessThanOrEqual(bounds.x + bounds.width);
      expect(n.position.y + HUB_CARD_H).toBeLessThanOrEqual(bounds.y + bounds.height);
    }
  });

  it('is deterministic', () => {
    expect(buildHubLayout(ALL_GAMES)).toEqual(layout);
  });

  it('handles an empty registry without NaN bounds', () => {
    const empty = buildHubLayout([] as GameDef[]);
    expect(empty.games).toEqual([]);
    expect(empty.bounds.width).toBeGreaterThan(0);
  });
});
