// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./company-interview-tags.css', import.meta.url), 'utf8');

describe('company-interview-tags.css', () => {
  it('keeps named compact +N and the source icon on the pill line instead of 26px islands', () => {
    expect(css).toMatch(
      /\.company-interview-tags--compact:not\(\.company-interview-tags--logos\) \.company-avatar\s*\{[\s\S]*?width:\s*16px;[\s\S]*?height:\s*16px;/,
    );
    expect(css).toMatch(
      /\.company-interview-tags--compact:not\(\.company-interview-tags--logos\)\s+\.company-interview-tags__overflow\s*\{[\s\S]*?min-width:\s*1\.35rem;[\s\S]*?min-height:\s*1\.35rem;/,
    );
    expect(css).toMatch(
      /\.company-interview-tags--compact \.company-interview-tags__sources\s*\{[\s\S]*?min-height:\s*1\.35rem;/,
    );
  });

  it('halves the logo stack inside the session problems table', () => {
    expect(css).toMatch(
      /\.plan-problems-table \.company-interview-tags--logos \.company-avatar\s*\{[\s\S]*?width:\s*13px;[\s\S]*?height:\s*13px;/,
    );
    expect(css).toMatch(
      /\.plan-problems-table \.company-interview-tags--logos \.company-interview-tags__overflow\s*\{[\s\S]*?min-width:\s*13px;[\s\S]*?min-height:\s*13px;/,
    );
    expect(css).toMatch(
      /\.plan-problems-table \.company-interview-tags--logos \.company-interview-tags__sources\s*\{[\s\S]*?width:\s*13px;[\s\S]*?min-height:\s*13px;/,
    );
  });
});
