import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Dialogs, popovers and sheets are portaled to <body>, outside every
 * `[data-density]` host. Before index.css gave portal layers the scale, a
 * portaled `var(--fs-2xs)` resolved to nothing and the sign-in popover's legal
 * line rendered at 16px. This pins the portal selectors and keeps the three
 * density rungs defining the same tokens, so no rung leaves one empty.
 */
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

const PORTAL = 'body > :not(#root, #consent-root)';

type Rule = { selectors: string[]; tokens: string[] };

const RULES: Rule[] = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
  selectors: match[1]!.split(/,(?![^(]*\))/).map((part) => part.replace(/\s+/g, ' ').trim()),
  tokens: [...match[2]!.matchAll(/(--[\w-]+)\s*:/g)].map((token) => token[1]!).sort(),
}));

function ruleWith(selector: string): Rule {
  const rule = RULES.find((candidate) => candidate.selectors.includes(selector));
  if (!rule) throw new Error(`index.css has no rule for ${selector}`);
  return rule;
}

describe('density tokens for portaled UI', () => {
  const compact = ruleWith("[data-density='compact']");
  const ultra = ruleWith("[data-density='ultra']");
  const spacious = ruleWith("[data-density='spacious']");

  it('gives portal layers the compact scale by default and the viewer density when set', () => {
    expect(compact.selectors).toContain(':where(#consent-root)');
    expect(compact.tokens).toContain('--fs-tight');
    expect(compact.selectors).toContain(`:where(${PORTAL})`);
    expect(ultra.selectors).toContain(`:where(:root[data-ui-density='ultra'] ${PORTAL})`);
    expect(spacious.selectors).toContain(`:where(:root[data-ui-density='spacious'] ${PORTAL})`);
  });

  it('defines the same tokens on every density rung', () => {
    expect(compact.tokens).toContain('--fs-2xs');
    expect(ultra.tokens).toEqual(compact.tokens);
    expect(spacious.tokens).toEqual(compact.tokens);
  });

  it('derives the display and node type steps for portals, but not the chrome offsets', () => {
    const derived = RULES.find(
      (rule) => rule.selectors.includes('[data-density]') && rule.tokens.includes('--fs-lg'),
    );
    expect(derived?.selectors).toContain(`:where(${PORTAL})`);
    expect(derived?.tokens).toEqual(expect.arrayContaining(['--fs-lg', '--node-fs-2xs']));
    expect(derived?.tokens.some((token) => token.startsWith('--chrome-'))).toBe(false);

    const chrome = RULES.find((rule) => rule.tokens.includes('--chrome-right'));
    expect(chrome?.selectors).toEqual(['[data-density]']);
  });
});
