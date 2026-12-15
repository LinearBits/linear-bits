/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openDojo, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';
import { DOJO_GAME_ID_BY_ARCADE_KIND } from '@/content/dojo/dojoRegistry';
import { PROBLEM_ARCADE_ENGINES } from '@/content/dojo/problem-arcade/_generated/problemArcadeIndex';
import {
  PROBLEM_ARCADE_ENGINE_KINDS,
  type ProblemArcadeEngineKind,
} from '@/content/dojo/problem-arcade/problemArcadeEngines';
import { problemArcadeGameIdForPlugin } from '@/content/dojo/problem-arcade/problemArcadeId';
import { authoringProblemDojoSeed } from '@/content/dojo/problem/problemDojoAuthoring.testSupport';
import { DOJO_GAME_MODULES } from '@/surfaces/learning/dojo/games/dojoGameModules';
import { problemArcadeSpecFromSeed } from './levels/arcadeSpec';

/**
 * The ladder test proves every generated board is solvable; this proves every
 * engine's page actually MOUNTS on one of those boards under its per-problem
 * id — the intro card opens, and dismissing it leaves a live stage behind. A
 * game whose board component throws on a generated level, or whose provider
 * cannot start from a problem's first rung, fails here rather than in a
 * learner's dialog.
 */
function firstProblemFor(kind: ProblemArcadeEngineKind): string {
  const entry = Object.entries(PROBLEM_ARCADE_ENGINES).find(([, k]) => k === kind);
  if (!entry) throw new Error(`no problem is routed to engine kind ${kind}`);
  return entry[0];
}

describe('per-problem arcade instances mount', () => {
  beforeAll(() => {
    // The frame reads the viewport query; happy-dom has no matchMedia.
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    cleanup();
    resetDojoDialogForTests();
    localStorage.clear();
  });

  // Flood stays a real engine, but no current problem is a four-neighbor grid
  // path, so the routing table deliberately leaves it unused.
  const routedKinds = PROBLEM_ARCADE_ENGINE_KINDS.filter((kind) =>
    Object.values(PROBLEM_ARCADE_ENGINES).includes(kind),
  );

  it('does not mount flood until a problem is routed to that engine', () => {
    expect(routedKinds).not.toContain('flood');
  });

  for (const kind of routedKinds) {
    it(`mounts the ${kind} instance on a generated ladder`, async () => {
      const pluginId = firstProblemFor(kind);
      const seed = authoringProblemDojoSeed(pluginId);
      expect(seed, pluginId).toBeDefined();
      const spec = problemArcadeSpecFromSeed(seed!);
      const module = DOJO_GAME_MODULES[DOJO_GAME_ID_BY_ARCADE_KIND[kind]!];
      expect(module?.instance, kind).toBeDefined();
      const { default: Instance } = await module!.instance!();

      // Instances live in the shared dialog, never on a route of their own.
      const gameId = problemArcadeGameIdForPlugin(pluginId);
      openDojo({ gameId });
      render(<Instance gameId={gameId} spec={spec} />);

      // A blocking intro still has Start level. The inline play brief does not:
      // the board is already live. (Anchored: the dock's "esc — restart level"
      // button would otherwise match too.)
      await waitFor(() => {
        const start = screen.queryByRole('button', { name: /^start level$/i });
        const stage = document.querySelector('.dojo-stage, [class*="-board"]');
        expect(start ?? stage).toBeTruthy();
      });
      const start = screen.queryByRole('button', { name: /^start level$/i });
      if (start) fireEvent.click(start);
      expect(screen.queryByRole('button', { name: /^start level$/i })).toBeNull();
      expect(document.querySelector('.dojo-stage, [class*="-board"]'), kind).not.toBeNull();
      expect(
        document.querySelector('.dojo-scribble__line')?.textContent?.trim(),
        kind,
      ).toBeTruthy();
      // The first case pays for compiling the shared dojo shell.
    }, 30_000);
  }

  const designLabProblems = Object.entries(PROBLEM_ARCADE_ENGINES)
    .filter(([id, kind]) => id.startsWith('prep-design-') && kind === 'design-lab')
    .map(([id]) => id);

  it.each(designLabProblems)(
    'mounts the %s operation board with playable choices',
    async (pluginId) => {
      const seed = authoringProblemDojoSeed(pluginId);
      expect(seed, pluginId).toBeDefined();
      const spec = problemArcadeSpecFromSeed(seed!);
      const module = DOJO_GAME_MODULES[DOJO_GAME_ID_BY_ARCADE_KIND['design-lab']!];
      const { default: Instance } = await module!.instance!();
      const gameId = problemArcadeGameIdForPlugin(pluginId);
      openDojo({ gameId });
      render(<Instance gameId={gameId} spec={spec} />);
      const board = await waitFor(() => {
        const stage = document.querySelector('.design-lab-board');
        expect(stage).not.toBeNull();
        return stage!;
      });
      expect(board.textContent).toContain('Design Lab');
      expect(board.querySelectorAll('button').length).toBeGreaterThanOrEqual(2);
    },
    30_000,
  );
});
