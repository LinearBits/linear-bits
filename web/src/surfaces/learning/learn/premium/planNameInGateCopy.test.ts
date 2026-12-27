import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Gate and upsell copy must name the plan that actually grants the feature, not
 * the literal "Pro".
 *
 * The 2026-08 audit found seven surfaces writing "Pro" out by hand — a locked
 * lesson headlined "This lesson is part of Pro" directly above a body reading
 * "Upgrade to Starter"; the run-studio toolbar said "locked — Pro plan" beside
 * an upsell that resolved the real plan; the plan runner told a signed-out
 * learner "Pro is required" for a lock a FREE account clears.
 *
 * Resolve it instead: `lockPlanLabel(unlock)`, `planDisplayName(planId, catalog)`,
 * or `usePremiumFeature(feature).minPlan`.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** Files whose whole job is gate / upsell / lock copy. */
const GATE_FILES = [
  'surfaces/learning/learn/premium/PracticeLockedNotice.tsx',
  'surfaces/learning/learn/premium/CodeRunLockNotice.tsx',
  'surfaces/learning/learn/premium/PremiumFeatureUpsell.tsx',
  'surfaces/learning/learn/premium/FeaturePlanGate.tsx',
  'surfaces/learning/learn/studio/LessonSurface.tsx',
  'surfaces/learning/learn/plans/PlanRunner.tsx',
  'surfaces/learning/panels/problem/run-studio/RunStudioToolbar.tsx',
  'surfaces/commerce/billing/cards/ContentLockChip.tsx',
  'surfaces/learning/learn/premium/ProSolutionLanguageGate.tsx',
  'surfaces/learning/learn/premium/CatalogItemGate.tsx',
  'surfaces/learning/learn/premium/TokenWall.tsx',
  'surfaces/learning/learn/premium/lockedAffordances.tsx',
  // Type-along code-insight locks (tooltips, aria labels, palette commands).
  'surfaces/learning/learn/studio/components/TypeAlongModeControls.tsx',
  'surfaces/learning/learn/studio/components/TypeAlongPane.tsx',
  'surfaces/learning/learn/studio/components/typealong/TypeAlongCodeMenus.tsx',
  'surfaces/learning/learn/studio/components/typealong/TypeAlongCommandPalette.tsx',
  'surfaces/learning/learn/studio/components/typealong/TypeAlongCustomize.tsx',
  'surfaces/learning/learn/studio/components/typealong/TypeAlongHeaderActions.tsx',
  'surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet.tsx',
  'components/code/CodeShapeTrigger.tsx',
  'surfaces/learning/learn/problems/CodeInsightPopover.tsx',
];

/** "Pro" as a plan name in a rendered string — not `PRO_` constants or types. */
const HARDCODED = /(?:'|"|`|>|\s)(?:with|to|on the|is a|part of|—) Pro(?:\s+plan|\b)/;

describe('gate copy never hardcodes a plan name', () => {
  it.each(GATE_FILES)('%s resolves the plan instead of writing "Pro"', (relative) => {
    const file = join(SRC, relative);
    const offenders: string[] = [];
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        if (line.trim().startsWith('*') || line.trim().startsWith('//')) return;
        if (HARDCODED.test(line)) offenders.push(`${relative}:${index + 1}  ${line.trim()}`);
      });
    expect(offenders).toEqual([]);
  });
});

describe('the gate-copy allowlist stays honest', () => {
  it('names only files that exist', () => {
    for (const relative of GATE_FILES) {
      expect(statSync(join(SRC, relative)).isFile(), `${relative} is missing`).toBe(true);
    }
  });

  it('covers every premium gate component in the folder', () => {
    const dir = join(SRC, 'surfaces/learning/learn/premium');
    const gates = readdirSync(dir).filter(
      (name) =>
        /Gate|Notice|Upsell|Wall|Affordance/.test(name) &&
        name.endsWith('.tsx') &&
        !name.includes('.test.'),
    );
    for (const name of gates) {
      expect(GATE_FILES, `surfaces/learning/learn/premium/${name} is not covered`).toContain(
        `surfaces/learning/learn/premium/${name}`,
      );
    }
  });
});
