import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const OWNED_STYLES = [
  ['./auth/AuthPopoverPanel.tsx', './auth-popover.css'],
  ['./auth/ProductPlanGate.tsx', './product-auth-gate.css'],
  ['../surfaces/marketing/home/AboutMaker.tsx', './AboutMaker.css'],
  ['../surfaces/marketing/home/LandingSiteFooter.tsx', './LandingSiteFooter.css'],
] as const;

describe('shared component style ownership', () => {
  it.each(OWNED_STYLES)('%s imports %s', (componentPath, stylesheet) => {
    const source = readFileSync(fileURLToPath(new URL(componentPath, import.meta.url)), 'utf8');
    expect(source).toContain(`import '${stylesheet}';`);
  });
});
