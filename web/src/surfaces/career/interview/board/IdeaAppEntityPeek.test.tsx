/** @vitest-environment happy-dom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { IdeaAppEntityPeekHost, openAppEntityPeek } from './IdeaAppEntityPeek';
import type { AppEntityAccess } from './appEntities/appEntityAccess';

const state = vi.hoisted(() => ({
  access: { read: false, reason: 'admin' } as AppEntityAccess,
}));

vi.mock('./appEntities/appEntityStore', () => ({
  useAppEntity: () => ({
    status: 'ready',
    entity: {
      view: {
        title: 'Unreleased: The Heap Hotel',
        subtitle: 'Data Structures · Part 3',
        blurb: 'Draft dek',
        facts: ['12 min read', 'Memory'],
      },
      gate: { type: 'admin' },
    },
  }),
}));
vi.mock('./appEntities/appEntityAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./appEntities/appEntityAccess')>()),
  useAppEntityAccess: () => state.access,
}));

afterEach(cleanup);

describe('IdeaAppEntityPeek', () => {
  it('shows a non-admin only the label and lock of an admin-preview article', () => {
    const runtime = createTestRuntime();
    state.access = { read: false, reason: 'admin' };
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaAppEntityPeekHost />
      </RuntimeProvider>,
    );
    act(() => openAppEntityPeek('n1', 'article', 'heap-hotel', { runtime }));
    const sheet = screen.getByTestId('idea-app-peek');
    expect(sheet.textContent).toMatch(/admin preview/);
    expect(sheet.textContent).not.toMatch(/Heap Hotel|Part 3|12 min read|Draft dek/);
  });

  it('shows an admin the whole article', () => {
    const runtime = createTestRuntime();
    state.access = { read: true, reason: null };
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaAppEntityPeekHost />
      </RuntimeProvider>,
    );
    act(() => openAppEntityPeek('n1', 'article', 'heap-hotel', { runtime }));
    const sheet = screen.getByTestId('idea-app-peek');
    expect(sheet.textContent).toMatch(/Unreleased: The Heap Hotel/);
    expect(sheet.textContent).toMatch(/Part 3/);
    expect(sheet.textContent).toMatch(/12 min read/);
  });
});
