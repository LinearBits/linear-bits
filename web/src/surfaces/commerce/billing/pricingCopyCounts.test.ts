import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Pricing, billing, runner and plan copy reads every library count from
 * `@/shell/config/siteStats`. The 2026-11-03 audit found "380+" on Pricing,
 * "391" on the home page and "20 free" typed into a dozen sentences, each
 * drifting on its own. This fails on a count typed back into copy.
 */
const COPY_SOURCES = [
  'surfaces/commerce/billing/catalog/freeTierCopy.ts',
  'surfaces/commerce/billing/catalog/pricingCatalog.ts',
  'surfaces/commerce/billing/cards/PlanCard.tsx',
  'surfaces/commerce/billing/checkout/PremiumUpgradeDialog.tsx',
  'surfaces/commerce/billing/pages/PricingComparison.tsx',
  'surfaces/commerce/billing/pages/PricingPage.tsx',
  'surfaces/marketing/home/LandingPricing.tsx',
  'shell/auth/strings.ts',
  'surfaces/learning/learn/plans/PlanProblemAccessDialog.tsx',
  'surfaces/learning/learn/studio/components/runner/runMeter.tsx',
  'surfaces/learning/panels/problem/RunStudioBody.tsx',
  'platform/api/billingApi.ts',
] as const;

/** Quoted copy only — a count in a comment or an identifier is not shown to anyone. */
function copyLiterals(source: string): string[] {
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  const literals = withoutComments.match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) ?? [];
  // JSX text sits between tags, outside quotes.
  const jsxText = withoutComments.match(/>[^<>{}\n]*[A-Za-z][^<>{}\n]*</g) ?? [];
  return [...literals, ...jsxText];
}

const HAND_TYPED_COUNT = [
  /\b\d{2,4}\+/, // "380+"
  /\b\d{2,4}(?:-| )problems?\b/i, // "391-problem library", "391 problems"
  /\b\d{2,4} (?:free|core|interview|foundational)\b/i, // "20 free", "20 core problems"
  /\b(?:library|catalog) of \d{2,4}\b/i,
];

describe('pricing copy counts', () => {
  it.each(COPY_SOURCES)('%s types no library count into copy', (path) => {
    const source = readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
    const offenders = copyLiterals(source).filter((text) =>
      HAND_TYPED_COUNT.some((pattern) => pattern.test(text)),
    );
    expect(offenders).toEqual([]);
  });

  it('flags the shapes the audit found', () => {
    const offenders = copyLiterals(
      "const a = 'Complete 380+ problem library'; const b = `Explore 20 core problems`; <p>We have 391 problems</p>",
    ).filter((text) => HAND_TYPED_COUNT.some((pattern) => pattern.test(text)));
    expect(offenders).toHaveLength(3);
  });
});
