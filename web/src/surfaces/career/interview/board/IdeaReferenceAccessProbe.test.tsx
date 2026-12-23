/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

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
const env = (hideSolutions: boolean, role = 'guest', runtime: AppRuntime = currentAppRuntime()) =>
  ({
    runtime,
    role: () => role,
    candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions }),
  }) as unknown as IdeaNodeEnv;

afterEach(() => {
  cleanup();
  access.state = 'resolving';
});

describe('reference solution access', () => {
  it('knows a card nobody has scrolled to once the board probes its problem', () => {
    const runtime = createTestRuntime();
    const offscreen = card('c1', 'two-sum');
    const notes = [offscreen];
    const { rerender, unmount } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaReferenceAccessProbe notes={notes} env={env(false, 'guest', runtime)} />
      </RuntimeProvider>,
    );
    // Still checking: hidden.
    expect(referenceReadable(offscreen, runtime)).toBe(false);
    access.state = 'open';
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaReferenceAccessProbe notes={notes} env={env(false, 'guest', runtime)} />
      </RuntimeProvider>,
    );
    expect(referenceReadable(offscreen, runtime)).toBe(true);
    // The host hides solutions from this candidate: hidden again (never from the host).
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaReferenceAccessProbe notes={notes} env={env(true, 'guest', runtime)} />
      </RuntimeProvider>,
    );
    expect(referenceReadable(offscreen, runtime)).toBe(false);
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaReferenceAccessProbe notes={notes} env={env(true, 'host', runtime)} />
      </RuntimeProvider>,
    );
    expect(referenceReadable(offscreen, runtime)).toBe(true);
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaReferenceAccessProbe notes={notes} env={env(false, 'guest', runtime)} />
      </RuntimeProvider>,
    );
    unmount();
    expect(referenceReadable(offscreen, runtime)).toBe(false);
    resetReferenceAccessForTests(runtime);
  });

  it('keeps a mounted card’s verdict while any of its copies is mounted', () => {
    const runtime = createTestRuntime();
    const note = card('c2', 'lru');
    const first = holdReferenceCard('c2', true, runtime);
    const second = holdReferenceCard('c2', true, runtime);
    first();
    expect(referenceReadable(note, runtime)).toBe(true);
    second();
    expect(referenceReadable(note, runtime)).toBe(false);
  });
});
