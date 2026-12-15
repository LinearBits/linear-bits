/**
 * Contract: every animation with an authored focus map resolves a real line for
 * every move it can emit, in every language port it ships.
 *
 * The map is regexes over source text, so it is exactly the kind of thing that
 * rots silently — a renamed variable in one port, a rewritten Java solution, a
 * new move type in a recorder, and the replay quietly stops highlighting. This
 * runs the actual plugins over their actual inputs and checks every frame.
 */
import { describe, expect, it } from 'vitest';
import { loadAnimation as loadPlugin } from '@linear-anim/animations/authoring';
import { isPrimaryChainVariant, type CodeVariant } from '@/domain/learn/codeVariants';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import {
  animationsWithCodeFocus,
  ensureAnimationAutoFocus,
  focusLineForMove,
} from './animationCodeFocus';

/**
 * The ports the replay can actually put on screen — mirrors `pickReplayVariant`:
 * the primary approach (alternates are different algorithms, and the frames
 * describe the primary one) in a language the studio teaches.
 */
function replayableSources(plugin: {
  code?: CodeVariant | undefined;
  extraCode?: CodeVariant[] | undefined;
}): CodeVariant[] {
  return [plugin.code, ...(plugin.extraCode ?? [])].filter(
    (variant): variant is CodeVariant =>
      Boolean(variant?.text?.trim()) &&
      isPrimaryChainVariant(variant as CodeVariant) &&
      normalizeProgrammingLanguage((variant as CodeVariant).lang) !== null,
  );
}

/**
 * Distinct steps, collapsing the numbers a caption interpolates: "3 < parent 5"
 * and "1 < parent 5" are the same step, but "… parent …" and "… child …" are
 * not — and a caption-gated rule has to see both.
 */
function distinctSteps(frames: readonly { move: { type: string; caption: string } }[]) {
  const byShape = new Map<string, { type: string; caption: string }>();
  for (const { move } of frames) {
    byShape.set(`${move.type}::${move.caption.replaceAll(/\d+/g, '#')}`, {
      type: move.type,
      caption: move.caption,
    });
  }
  return [...byShape.values()];
}

type Gap = { animation: string; lang: string; move: string; caption: string };

describe('animation code focus (live plugins)', () => {
  it(
    'resolves a line for every move of every mapped animation, in every port',
    { timeout: 60_000 },
    async () => {
      const auto = await ensureAnimationAutoFocus();
      const gaps: Gap[] = [];
      const covered: string[] = [];

      for (const id of animationsWithCodeFocus(auto)) {
        const plugin = await loadPlugin(id);
        expect(plugin, `${id} should load`).toBeTruthy();
        if (!plugin) continue;

        const sources = replayableSources(plugin);
        expect(sources.length, `${id} should ship a primary solution`).toBeGreaterThan(0);

        // Every authored input, so branch-only steps (MISS, BACKTRACK, REJECT…)
        // are exercised too.
        const steps = distinctSteps(plugin.inputs.flatMap((input) => plugin.record(input.value)));
        expect(steps.length, `${id} should record at least one move`).toBeGreaterThan(0);

        for (const variant of sources) {
          const lines = variant.text.split('\n');
          for (const step of steps) {
            const line = focusLineForMove(id, step, lines, auto);
            const lang = variant.lang ?? variant.file ?? '?';
            if (line === null) {
              gaps.push({
                animation: id,
                lang,
                move: step.type,
                caption: step.caption.slice(0, 60),
              });
              continue;
            }
            // A resolved line must be a real, non-blank statement.
            expect(lines[line]?.trim(), `${id}/${lang}/${step.type}`).toBeTruthy();
            covered.push(`${id}/${lang}/${step.type}`);
          }
        }
      }

      expect(gaps, `unmapped moves:\n${gaps.map((g) => JSON.stringify(g)).join('\n')}`).toEqual([]);
      expect(covered.length).toBeGreaterThan(100);
    },
  );

  it('never points two different moves of one animation at the same line by accident', async () => {
    // Binary search is the reference case: its six moves are six distinct
    // statements in every port it ships.
    const plugin = await loadPlugin('binary-search');
    expect(plugin).toBeTruthy();
    if (!plugin) return;

    for (const variant of replayableSources(plugin)) {
      const lines = variant.text.split('\n');
      const seen = new Map<number, string>();
      for (const move of ['INIT', 'MID', 'FOUND', 'RIGHT', 'LEFT', 'MISS']) {
        const line = focusLineForMove('binary-search', move, lines);
        expect(line, `${variant.lang}/${move}`).not.toBeNull();
        if (line === null) continue;
        expect(
          seen.get(line),
          `${variant.lang}: ${move} collides with ${seen.get(line)} on line ${line + 1}`,
        ).toBeUndefined();
        seen.set(line, move);
      }
    }
  });
});
