/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AuthContext, type AuthApi } from '@/platform/session/authContext';
import { IdeaAppEntityResults } from './IdeaAppEntityResults';

const { search } = vi.hoisted(() => ({ search: vi.fn() }));
vi.mock('./appEntities/appEntityRegistry', () => ({
  appEntityAdapter: () => undefined,
  presetForEntityRef: (ref: { id: string }) => ({ kind: 'problem', title: ref.id }),
  searchAppEntities: search,
}));

describe('From the app results', () => {
  it('lists hits as cards to add', async () => {
    search.mockResolvedValueOnce([
      {
        id: 'two-sum',
        title: 'Two Sum',
        label: 'Problem',
        ref: { kind: 'problem', id: 'two-sum' },
      },
    ]);
    const onChoose = vi.fn();
    render(<IdeaAppEntityResults query="two" onChoose={onChoose} />);
    (await screen.findByRole('button', { name: /Two Sum/ })).click();
    expect(onChoose).toHaveBeenCalledWith({ kind: 'problem', title: 'two-sum' });
  });

  it('settles a failed search as no matches instead of searching for good', async () => {
    search.mockRejectedValueOnce(new Error('offline'));
    render(<IdeaAppEntityResults query="graphs" onChoose={vi.fn()} />);
    expect(screen.getByText('Searching the app…')).toBeTruthy();
    expect(await screen.findByText('Nothing in the app matches “graphs”.')).toBeTruthy();
  });

  it('searches articles only for owner and admin sessions', async () => {
    search.mockResolvedValue([]);
    render(<IdeaAppEntityResults query="loci" onChoose={vi.fn()} />);
    await waitFor(() =>
      expect(search).toHaveBeenCalledWith('loci', 16, { includeArticles: false }),
    );
    search.mockClear();
    render(
      <AuthContext.Provider
        value={
          {
            loading: false,
            isAnonymous: false,
            profile: { id: 'admin', email: 'ops@linearbits.com', admin_role: 'admin' },
          } as AuthApi
        }
      >
        <IdeaAppEntityResults query="loci" onChoose={vi.fn()} />
      </AuthContext.Provider>,
    );
    await waitFor(() => expect(search).toHaveBeenCalledWith('loci', 16, { includeArticles: true }));
  });
});
