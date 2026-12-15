/** @vitest-environment happy-dom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthApi } from '@/platform/session/authContext';

const loads = vi.hoisted(() => ({
  calls: [] as string[],
  resolve: [] as ((v: unknown) => void)[],
  reject: [] as ((e: unknown) => void)[],
  watchers: new Set<() => void>(),
  watched: false,
}));

vi.mock('./appEntityRegistry', () => ({
  appEntityAdapter: () => ({
    type: 'lesson',
    load: (id: string) =>
      new Promise((resolve, reject) => {
        loads.calls.push(id);
        loads.resolve.push(resolve);
        loads.reject.push(reject);
      }),
    watch: loads.watched
      ? (onChange: () => void) => {
          loads.watchers.add(onChange);
          return () => loads.watchers.delete(onChange);
        }
      : undefined,
  }),
}));

import { resetAppEntityCacheForTests, useAppEntity } from './appEntityStore';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import type { Catalog } from '@/content/catalog';

function Face() {
  const state = useAppEntity('lesson', 'graphs-1');
  return <p>{state.status === 'ready' ? (state.entity as any).title : state.status}</p>;
}

const as = (id: string | null) => ({ profile: id ? { id } : null }) as unknown as AuthApi;

afterEach(() => {
  cleanup();
  resetAppEntityCacheForTests();
  loads.calls.length = 0;
  loads.resolve.length = 0;
  loads.reject.length = 0;
  loads.watchers.clear();
  loads.watched = false;
  resetLiveCatalogForTests();
});

describe('app entity faces per viewer', () => {
  it('waits for sign-in to resolve instead of loading once signed out and again signed in', async () => {
    const { rerender } = render(
      <AuthContext.Provider value={{ loading: true, profile: null } as unknown as AuthApi}>
        <Face />
      </AuthContext.Provider>,
    );
    expect(loads.calls).toHaveLength(0);
    rerender(
      <AuthContext.Provider value={as('ada')}>
        <Face />
      </AuthContext.Provider>,
    );
    expect(loads.calls).toHaveLength(1);
  });

  it('forgets a viewer’s faces when someone else signs in, and drops their late loads', async () => {
    const { rerender } = render(
      <AuthContext.Provider value={as('ada')}>
        <Face />
      </AuthContext.Provider>,
    );
    await act(async () => loads.resolve[0]!({ title: 'Ada: 3 of 5 done' }));
    expect(screen.getByText('Ada: 3 of 5 done')).toBeTruthy();

    // Ada signs out in this tab: the face loads again, for nobody in particular.
    rerender(
      <AuthContext.Provider value={as(null)}>
        <Face />
      </AuthContext.Provider>,
    );
    expect(screen.queryByText('Ada: 3 of 5 done')).toBeNull();
    expect(loads.calls).toHaveLength(2);
    // Bea signs in before the signed-out load lands: that answer is dropped.
    rerender(
      <AuthContext.Provider value={as('bea')}>
        <Face />
      </AuthContext.Provider>,
    );
    await act(async () => loads.resolve[1]!({ title: 'Signed out face' }));
    expect(screen.queryByText('Signed out face')).toBeNull();
    await act(async () => loads.resolve[2]!({ title: 'Bea: 0 of 5 done' }));
    expect(screen.getByText('Bea: 0 of 5 done')).toBeTruthy();
  });
});

describe('watched app entity faces', () => {
  it('reload in place when the state they show moves, keeping the face on a failed reload', async () => {
    loads.watched = true;
    render(
      <AuthContext.Provider value={as('ada')}>
        <Face />
      </AuthContext.Provider>,
    );
    await act(async () => loads.resolve[0]!({ title: '0 of 5 levels cleared' }));
    expect(screen.getByText('0 of 5 levels cleared')).toBeTruthy();

    // The account's synced levels land in the store: the face follows, with no loading flash.
    act(() => loads.watchers.forEach((onChange) => onChange()));
    expect(loads.calls).toHaveLength(2);
    expect(screen.getByText('0 of 5 levels cleared')).toBeTruthy();
    await act(async () => loads.resolve[1]!({ title: '3 of 5 levels cleared' }));
    expect(screen.getByText('3 of 5 levels cleared')).toBeTruthy();

    act(() => loads.watchers.forEach((onChange) => onChange()));
    await act(async () => loads.reject[2]!(new Error('offline')));
    expect(screen.getByText('3 of 5 levels cleared')).toBeTruthy();
  });
});

describe('catalog-backed app entity faces', () => {
  it('loads a face again once the live catalog lands instead of keeping it missing', async () => {
    render(
      <AuthContext.Provider value={as('ada')}>
        <Face />
      </AuthContext.Provider>,
    );
    // The boot catalog does not have the lesson yet.
    await act(async () => loads.resolve[0]!(null));
    expect(screen.getByText('missing')).toBeTruthy();

    act(() => setLiveCatalog({ items: [] } as unknown as Catalog, 'api'));
    expect(loads.calls).toHaveLength(2);
    await act(async () => loads.resolve[1]!({ title: 'Graphs 1' }));
    expect(screen.getByText('Graphs 1')).toBeTruthy();
  });

  it('re-reads a face whose load was still reading the old catalog', async () => {
    render(
      <AuthContext.Provider value={as('ada')}>
        <Face />
      </AuthContext.Provider>,
    );
    act(() => setLiveCatalog({ items: [] } as unknown as Catalog, 'api'));
    expect(loads.calls).toHaveLength(1);

    await act(async () => loads.resolve[0]!(null));
    expect(loads.calls).toHaveLength(2);
    await act(async () => loads.resolve[1]!({ title: 'Graphs 1' }));
    expect(screen.getByText('Graphs 1')).toBeTruthy();
  });
});
