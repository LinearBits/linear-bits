/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentReactionBar } from './ContentReactionBar';

const reactionGate = vi.hoisted(() => ({
  signedIn: false,
  loading: false,
  openAuthDialog: vi.fn(),
  fetchContentReaction: vi.fn(),
  setContentReaction: vi.fn(),
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    reactionGate.loading
      ? { loading: true, userId: null, isAnonymous: true, identityEpoch: 0 }
      : reactionGate.signedIn
        ? { userId: 'user-1', isAnonymous: false, identityEpoch: 1 }
        : null,
}));

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => reactionGate.openAuthDialog(...args),
}));

vi.mock('@/platform/api/learningApi', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/learningApi')>(
    '@/platform/api/learningApi',
  );
  return {
    ...actual,
    fetchContentReaction: (...args: unknown[]) => reactionGate.fetchContentReaction(...args),
    setContentReaction: (...args: unknown[]) => reactionGate.setContentReaction(...args),
  };
});

describe('ContentReactionBar', () => {
  beforeEach(() => {
    reactionGate.signedIn = false;
    reactionGate.loading = false;
    reactionGate.openAuthDialog.mockReset();
    reactionGate.fetchContentReaction.mockReset();
    reactionGate.setContentReaction.mockReset();
    reactionGate.fetchContentReaction.mockReturnValue(new Promise(() => {}));
    flagsOff.clear();
  });

  it('shows the chips only while content reactions are switched on', () => {
    reactionGate.signedIn = true;
    const bar = (
      <ContentReactionBar entityType="animation" entityId="climbing-stairs" label="React" />
    );
    const on = render(bar);
    expect(screen.getByRole('group', { name: 'React' })).toBeTruthy();
    on.unmount();
    reactionGate.fetchContentReaction.mockClear();

    flagsOff.add('content_reactions');
    const { container } = render(bar);
    expect(container.innerHTML).toBe('');
    expect(reactionGate.fetchContentReaction).not.toHaveBeenCalled();
  });

  it('renders the same three chips for an animation, a scene, and a game', () => {
    reactionGate.signedIn = true;
    const cases = [
      ['animation', 'climbing-stairs', 'React to this animation'],
      ['scene', 'two-sum:front-scene', 'React to this scene'],
      ['game', 'problem-arcade:two-sum', 'React to this game'],
    ] as const;

    for (const [entityType, entityId, label] of cases) {
      const view = render(
        <ContentReactionBar entityType={entityType} entityId={entityId} label={label} />,
      );
      const group = screen.getByRole('group', { name: label });
      expect(group.querySelector('[data-reaction="locks-in"]')).toBeTruthy();
      expect(group.querySelector('[data-reaction="over-the-top"]')).toBeTruthy();
      expect(group.querySelector('[data-reaction="hard-to-picture"]')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Clicks & Solid/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Over the Top/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Hard to Picture/i })).toBeTruthy();
      view.unmount();
    }
  });

  it('renders nothing while identity is still loading, even with seeded counts', () => {
    reactionGate.loading = true;
    const { container } = render(
      <ContentReactionBar
        entityType="scene"
        entityId="two-sum:scene-1"
        label="React to this scene"
        seedCounts={{ 'over-the-top': 2 }}
      />,
    );
    // Neither the guest summary nor the buttons: the answer is not known yet.
    expect(container.innerHTML).toBe('');
    expect(screen.queryByRole('group')).toBeNull();
    expect(reactionGate.fetchContentReaction).not.toHaveBeenCalled();
  });

  it('shows a guest nothing and asks the server nothing', () => {
    const { container } = render(
      <ContentReactionBar entityType="game" entityId="number-duel" label="React to this game" />,
    );
    expect(container.innerHTML).toBe('');
    expect(screen.queryByRole('button')).toBeNull();
    // There is no vote a guest could cast, so there is nothing to read either.
    expect(reactionGate.fetchContentReaction).not.toHaveBeenCalled();
  });

  it('shows a guest nothing even when the server rendered counts', () => {
    const { container } = render(
      <ContentReactionBar
        entityType="scene"
        entityId="two-sum:scene-1"
        label="React to this scene"
        seedCounts={{ 'over-the-top': 2 }}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('seeds a signed-in bar from server-rendered counts before the read lands', () => {
    reactionGate.signedIn = true;
    render(
      <ContentReactionBar
        entityType="scene"
        entityId="two-sum:scene-1"
        label="React to this scene"
        seedCounts={{ 'over-the-top': 2 }}
      />,
    );
    const top = screen.getByRole('button', { name: /Over the Top/i });
    expect(top.querySelector('.content-reaction-bar__count')?.textContent).toBe('2');
    expect(reactionGate.fetchContentReaction).toHaveBeenCalledWith(
      'scene',
      'two-sum:scene-1',
      expect.any(AbortSignal),
    );
  });

  it('toggles the signed-in vote and moves the count with it', async () => {
    reactionGate.signedIn = true;
    reactionGate.setContentReaction.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        counts: { 'locks-in': 1, 'over-the-top': 0, 'hard-to-picture': 0 },
        mine: 'locks-in',
      },
    });
    render(<ContentReactionBar entityType="game" entityId="number-duel" label="React" />);
    const solid = () => screen.getByRole('button', { name: /Clicks & Solid/i });
    fireEvent.click(solid());
    expect(solid().getAttribute('aria-pressed')).toBe('true');
    await act(async () => {});
    expect(reactionGate.setContentReaction).toHaveBeenCalledWith('game', 'number-duel', 'locks-in');
    expect(solid().querySelector('.content-reaction-bar__count')?.textContent).toBe('1');
  });

  it('blocks overlapping votes, restores the previous count on failure and retries the original vote', async () => {
    reactionGate.signedIn = true;
    reactionGate.setContentReaction
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          counts: { 'locks-in': 1, 'over-the-top': 0, 'hard-to-picture': 0 },
          mine: 'locks-in',
        },
      });
    render(<ContentReactionBar entityType="game" entityId="retry-game" label="React" />);
    const vote = screen.getByRole('button', { name: /Clicks & Solid/i });
    fireEvent.click(vote);
    expect(vote.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Saving reaction…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Over the Top/i }));
    await screen.findByRole('alert');
    expect(reactionGate.setContentReaction).toHaveBeenCalledTimes(1);
    expect(vote.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await act(async () => {});
    expect(reactionGate.setContentReaction).toHaveBeenLastCalledWith(
      'game',
      'retry-game',
      'locks-in',
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(vote.getAttribute('aria-pressed')).toBe('true');
  });

  it('does not carry an in-flight reaction onto the next entity the bar shows', () => {
    reactionGate.signedIn = true;
    reactionGate.setContentReaction.mockReturnValue(new Promise(() => {}));
    const view = render(
      <ContentReactionBar entityType="animation" entityId="anim-a" label="React" />,
    );
    const solid = () => screen.getByRole('button', { name: /Clicks & Solid/i });
    fireEvent.click(solid());
    expect(solid().getAttribute('aria-pressed')).toBe('true');

    view.rerender(<ContentReactionBar entityType="animation" entityId="anim-b" label="React" />);
    expect(solid().getAttribute('aria-pressed')).toBe('false');
    expect(solid().querySelector('.content-reaction-bar__count')?.textContent).toBe('0');
  });
});
