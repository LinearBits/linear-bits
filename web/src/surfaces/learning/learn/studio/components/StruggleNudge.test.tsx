/** @vitest-environment happy-dom */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { StruggleSignal } from '@/domain/learn/struggleSignals';
import { StruggleNudge } from './StruggleNudge';

const SHELL = join(dirname(fileURLToPath(import.meta.url)), '../../../../..');

const signal = (over: Partial<StruggleSignal> = {}): StruggleSignal =>
  ({
    struggling: true,
    intervention: 'offer_hint',
    reason: 'Two misses in a row — want a hint?',
    ...over,
  }) as StruggleSignal;

function callSites(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return callSites(full);
    if (!/\.tsx$/.test(entry) || /\.test\.tsx$/.test(entry)) return [];
    const source = readFileSync(full, 'utf8');
    return source.includes('<StruggleNudge') ? [full] : [];
  });
}

describe('StruggleNudge', () => {
  it('renders the hint control when the reason offers one', () => {
    render(<StruggleNudge struggle={signal()} onOfferHint={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Show a hint' })).toBeTruthy();
  });

  it('withholds it for a prerequisite nudge, which offers no hint', () => {
    render(
      <StruggleNudge
        struggle={signal({ intervention: 'suggest_prerequisite', reason: 'Shore up the basics.' })}
        onOfferHint={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Show a hint' })).toBeNull();
  });

  /**
   * The `offer_hint` reasons literally say "want a hint?" and "a hint is
   * available whenever you want one". CodeStudio rendered this nudge with no
   * `onOfferHint`, so the button never appeared and the offer went nowhere.
   * A caller that cannot honour the offer must not render the nudge at all.
   */
  it('is never rendered without a way to honour the offer', () => {
    const sites = callSites(SHELL);
    expect(sites.length).toBeGreaterThan(0);
    const missing = sites.filter((file) => {
      const source = readFileSync(file, 'utf8');
      const start = source.indexOf('<StruggleNudge');
      return !source.slice(start, start + 400).includes('onOfferHint');
    });
    expect(missing.map((file) => file.replace(SHELL, 'src'))).toEqual([]);
  });
});
