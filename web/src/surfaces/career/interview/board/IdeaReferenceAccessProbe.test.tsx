/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({ state: 'resolving' as 'resolving' | 'open' | 'locked' }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => ({ state: access.state }),
}));
vi.mock('@/surfaces/learning/learn/premium/practiceAccess', () => ({
  usePracticeAccess: () => ({ state: 'open' }),
  mergeCatalogItemAccess: (_practice: unknown, item: unknown) => item,
}));

import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import IdeaReferenceAccessProbe from './IdeaReferenceAccessProbe';
import {
  holdReferenceCard,
  referenceReadable,
  resetReferenceAccessForTests,
} from './ideaReferenceAccess';

const card = (id: string, problem: string) =>
  ({ id, kind: 'code', meta: { reference: true, problem } }) as unknown as IdeaNote;
const env = (hideSolutions: boolean, role = 'guest') =>
  ({
    role: () => role,
    candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions }),
  }) as unknown as IdeaNodeEnv;

afterEach(() => {
  cleanup();
  resetReferenceAccessForTests();
  access.state = 'resolving';
});

describe('reference solution access', () => {
  it('knows a card nobody has scrolled to once the board probes its problem', () => {
    const offscreen = card('c1', 'two-sum');
    const notes = [offscreen];
    const { rerender, unmount } = render(
      <IdeaReferenceAccessProbe notes={notes} env={env(false)} />,
    );
    // Still checking: hidden.
    expect(referenceReadable(offscreen)).toBe(false);
    access.state = 'open';
    rerender(<IdeaReferenceAccessProbe notes={notes} env={env(false)} />);
    expect(referenceReadable(offscreen)).toBe(true);
    // The host hides solutions from this candidate: hidden again (never from the host).
    rerender(<IdeaReferenceAccessProbe notes={notes} env={env(true)} />);
    expect(referenceReadable(offscreen)).toBe(false);
    rerender(<IdeaReferenceAccessProbe notes={notes} env={env(true, 'host')} />);
    expect(referenceReadable(offscreen)).toBe(true);
    rerender(<IdeaReferenceAccessProbe notes={notes} env={env(false)} />);
    unmount();
    expect(referenceReadable(offscreen)).toBe(false);
  });

  it('keeps a mounted card’s verdict while any of its copies is mounted', () => {
    const note = card('c2', 'lru');
    const first = holdReferenceCard('c2', true);
    const second = holdReferenceCard('c2', true);
    first();
    expect(referenceReadable(note)).toBe(true);
    second();
    expect(referenceReadable(note)).toBe(false);
  });
});
