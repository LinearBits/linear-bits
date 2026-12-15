import { describe, expect, it } from 'vitest';
import { DOJO_GAME_DEFINITIONS } from '@/content/dojo/dojoRegistry';
import { PROBLEM_ARCADE_ENGINE_KINDS } from '@/content/dojo/problem-arcade/problemArcadeEngines';
import { DOJO_GAME_MODULES } from './dojoGameModules';

/**
 * A Dojo game is declared in exactly two places: the content registry says what
 * it IS (title, tone, levels, engine kind), and the module map says where its
 * CODE is. These assertions are what stops the two halves from drifting — the
 * failure they prevent is a hub card that opens nothing, or a problem whose
 * game silently falls back to "no game Dojo yet".
 */
describe('dojo game modules', () => {
  it('gives every catalog game a page module', () => {
    for (const game of DOJO_GAME_DEFINITIONS) {
      expect(DOJO_GAME_MODULES[game.id], game.id).toBeDefined();
      expect(typeof DOJO_GAME_MODULES[game.id]!.page, game.id).toBe('function');
    }
  });

  it('gives every game a problem plays as a per-problem instance', () => {
    for (const game of DOJO_GAME_DEFINITIONS) {
      if (!game.arcadeKind) continue;
      expect(typeof DOJO_GAME_MODULES[game.id]!.instance, game.id).toBe('function');
    }
  });

  it('has no module without a catalog game behind it', () => {
    const catalogIds = new Set(DOJO_GAME_DEFINITIONS.map((game) => game.id));
    for (const gameId of Object.keys(DOJO_GAME_MODULES)) {
      expect(catalogIds.has(gameId), gameId).toBe(true);
    }
  });

  it('binds every engine kind to exactly one catalog game', () => {
    const byKind = new Map<string, string[]>();
    for (const game of DOJO_GAME_DEFINITIONS) {
      if (!game.arcadeKind) continue;
      byKind.set(game.arcadeKind, [...(byKind.get(game.arcadeKind) ?? []), game.id]);
    }
    for (const kind of PROBLEM_ARCADE_ENGINE_KINDS) {
      expect(byKind.get(kind), `engine kind ${kind} has no game`).toHaveLength(1);
    }
    // And no game claims a kind the engine list does not know about.
    for (const kind of byKind.keys()) {
      expect(PROBLEM_ARCADE_ENGINE_KINDS, kind).toContain(kind);
    }
  });

  it('keeps each game on its own level-id prefix', () => {
    const seen = new Map<string, string>();
    for (const game of DOJO_GAME_DEFINITIONS) {
      for (const levelId of game.levelIds) {
        expect(seen.has(levelId), `${levelId} is claimed by ${seen.get(levelId)} too`).toBe(false);
        seen.set(levelId, game.id);
      }
    }
  });
});
