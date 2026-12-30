// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { OrbitSnapshot } from '@/platform';

let runtime = createTestRuntime();
function render(ui: ReactElement) {
  const result = rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);
  return {
    ...result,
    rerender: (next: ReactElement) =>
      result.rerender(<RuntimeProvider runtime={runtime}>{next}</RuntimeProvider>),
  };
}

const mocks = vi.hoisted(() => ({
  flag: { enabled: true },
  auth: {
    loading: false,
    userId: null as string | null,
    isAnonymous: true,
    identityEpoch: 1,
    profile: null as { display_name: string; avatar_seed: string } | null,
    ensureSignedInAccount: vi.fn(async () => null as string | null),
  },
  openAuthDialog: vi.fn(),
  fetchOrbit: vi.fn(),
  setOrbitReaction: vi.fn(),
  clearOrbitReaction: vi.fn(),
  postOrbitComment: vi.fn(),
  editOrbitComment: vi.fn(),
  deleteOrbitComment: vi.fn(),
  listOrbitComments: vi.fn(),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => mocks.flag.enabled,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: mocks.openAuthDialog }));
vi.mock('@/platform', () => ({
  fetchOrbit: mocks.fetchOrbit,
  setOrbitReaction: mocks.setOrbitReaction,
  clearOrbitReaction: mocks.clearOrbitReaction,
  postOrbitComment: mocks.postOrbitComment,
  editOrbitComment: mocks.editOrbitComment,
  deleteOrbitComment: mocks.deleteOrbitComment,
  listOrbitComments: mocks.listOrbitComments,
}));
vi.mock('@/shell/ProfileCharacterAvatar', () => ({
  ProfileCharacterAvatar: ({ seed }: { seed: string }) => <span data-seed={seed} />,
}));

import { resetOrbitStoreForTests } from './orbitStore';
import { OrbitButton } from './OrbitButton';
import { OrbitDiscussion } from './OrbitDiscussion';
import { OrbitReactionBar } from './OrbitReactionBar';

const levels = (overTheTop: number, clicks = 0): OrbitSnapshot['levels'] => [
  { reaction: 'locks-in', count: clicks },
  { reaction: 'over-the-top', count: overTheTop },
  { reaction: 'hard-to-picture', count: 0 },
];

const snapshot: OrbitSnapshot = {
  entityType: 'item',
  entityId: 'two-sum-sorted',
  levels: levels(3),
  electrons: [
    {
      profileId: 'bob',
      displayName: 'Bob',
      avatarSeed: 'cache',
      reaction: 'over-the-top',
      reactedAt: '2026-09-14T12:00:00Z',
      commentId: null,
      excerpt: null,
    },
  ],
  overflow: {},
  mine: null,
  comments: [
    {
      id: 'c-bob',
      entityType: 'item',
      entityId: 'two-sum-sorted',
      author: { profileId: 'bob', displayName: 'Bob', avatarSeed: 'cache' },
      reaction: 'over-the-top',
      body: 'Store what you need, not what you have.',
      createdAt: '2026-09-14T12:00:00Z',
      editedAt: null,
      mine: false,
    },
  ],
  nextBefore: null,
  nextBeforeId: null,
  commentCount: 1,
  canModerate: false,
};

const quiet: OrbitSnapshot = { ...snapshot, comments: [], commentCount: 0 };

function signIn() {
  mocks.auth.userId = 'ada';
  mocks.auth.isAnonymous = false;
  mocks.auth.profile = { display_name: 'Ada', avatar_seed: 'buffer' };
  mocks.auth.ensureSignedInAccount.mockResolvedValue('ada');
}

beforeEach(() => {
  runtime = createTestRuntime();
  resetOrbitStoreForTests(runtime);
  mocks.flag.enabled = true;
  mocks.auth.loading = false;
  mocks.auth.userId = null;
  mocks.auth.isAnonymous = true;
  mocks.auth.identityEpoch = 1;
  mocks.auth.profile = null;
  mocks.auth.ensureSignedInAccount.mockReset().mockResolvedValue(null);
  mocks.openAuthDialog.mockReset();
  mocks.fetchOrbit.mockReset().mockResolvedValue({ ok: true, status: 200, data: snapshot });
  mocks.setOrbitReaction.mockReset();
  mocks.postOrbitComment.mockReset();
});

afterEach(cleanup);

const TRIGGER = 'Discussion — 1 comment';

async function openPanel(props: Partial<Parameters<typeof OrbitButton>[0]> = {}) {
  render(<OrbitButton entityType="item" entityId="two-sum-sorted" title="Two sum" {...props} />);
  const trigger = await screen.findByRole('button', { name: /^Discussion — / });
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'Discussion' });
  await screen.findByRole('region', { name: /comments?$/ });
  return dialog;
}

describe('OrbitButton', () => {
  it('keeps drafts scoped to the current discussion when switching entities', async () => {
    signIn();
    const { rerender } = render(<OrbitDiscussion entityType="item" entityId="two-sum-sorted" />);
    const input = await screen.findByRole('textbox', { name: 'Add a comment' });
    fireEvent.change(input, { target: { value: 'A note just for this problem' } });
    rerender(<OrbitDiscussion entityType="item" entityId="two-sum" />);
    expect(
      (await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Add a comment' })).value,
    ).toBe('');
    expect(mocks.postOrbitComment).not.toHaveBeenCalled();
  });

  it('searches loaded comments, filters by author and reverses their order', async () => {
    signIn();
    const mine = { ...snapshot.comments[0]!, id: 'c-ada', mine: true, body: 'My example' };
    mocks.fetchOrbit.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, comments: [mine, ...snapshot.comments], commentCount: 2 },
    });
    await openPanel();
    const search = screen.getByRole('searchbox', { name: 'Search loaded comments' });
    fireEvent.change(search, { target: { value: 'Store' } });
    expect(screen.queryByText('My example')).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oldest first' }));
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Store what you need');
  });

  it('renders nothing and reads nothing while the orbit flag is off', () => {
    mocks.flag.enabled = false;
    const { container } = render(<OrbitButton entityType="item" entityId="two-sum-sorted" />);
    expect(container.querySelector('button')).toBeNull();
    expect(mocks.fetchOrbit).not.toHaveBeenCalled();
  });

  it('reads the orbit once on mount and badges the comment count, not the votes', async () => {
    signIn();
    render(<OrbitButton entityType="item" entityId="two-sum-sorted" />);
    const trigger = await screen.findByRole('button', { name: TRIGGER });
    expect(trigger.classList.contains('orb-tool')).toBe(true);
    expect(trigger.querySelector('.orb-tool__badge')?.textContent).toBe('1');
    expect(mocks.fetchOrbit).toHaveBeenCalledTimes(1);
  });

  it('invites a signed-in learner to start an empty thread', async () => {
    signIn();
    mocks.fetchOrbit.mockResolvedValue({ ok: true, status: 200, data: quiet });
    render(<OrbitButton entityType="item" entityId="two-sum-sorted" />);
    const trigger = await screen.findByRole('button', {
      name: 'Discussion — start the conversation',
    });
    expect(trigger.querySelector('.orb-tool__badge')).toBeNull();
  });

  it('shows a visible caption beside the icon when hosts pass one', async () => {
    render(<OrbitButton entityType="item" entityId="two-sum-sorted" caption="Comments" />);
    const trigger = await screen.findByRole('button', { name: TRIGGER });
    expect(trigger.classList.contains('orb-tool--chip')).toBe(true);
    expect(trigger.classList.contains('orb-tool--label')).toBe(true);
    expect(trigger.querySelector('.orb-tool__caption')?.textContent).toBe('Comments');
  });

  it('does not raise the 3D label plate for a count-only chip', async () => {
    render(<OrbitButton entityType="item" entityId="two-sum-sorted" variant="chip" />);
    const trigger = await screen.findByRole('button', { name: TRIGGER });
    expect(trigger.classList.contains('orb-tool--chip')).toBe(true);
    expect(trigger.classList.contains('orb-tool--label')).toBe(false);
    expect(trigger.querySelector('.orb-tool__caption')).toBeNull();
  });

  it('hides from a guest until there is a comment to read', async () => {
    mocks.fetchOrbit.mockResolvedValue({ ok: true, status: 200, data: quiet });
    const { container } = render(<OrbitButton entityType="item" entityId="two-sum-sorted" />);
    await act(async () => {});
    // The read still runs: it is how a first comment becomes visible.
    expect(mocks.fetchOrbit).toHaveBeenCalledTimes(1);
    expect(container.querySelector('button')).toBeNull();
  });

  it('shows a guest the thread, no votes at all, and one sign-in call to action', async () => {
    const dialog = await openPanel();
    expect(dialog.querySelector('.orb-head__meta')?.textContent).toBe('Two sum · 1 comment');
    expect(screen.getByText('Store what you need, not what you have.')).not.toBeNull();
    // No chips, no counts, no vote pill on the comment, no "who reacted".
    expect(screen.queryByRole('group', { name: 'How did this land for you?' })).toBeNull();
    expect(dialog.querySelector('.orb-comment__vote')).toBeNull();
    expect(screen.queryByRole('button', { name: /See who reacted/ })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    const cta = screen.getByRole('button', { name: 'Sign in free' });
    expect(screen.getAllByRole('button', { name: /sign in/i })).toHaveLength(1);
    fireEvent.click(cta);
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'orbit' });
  });

  it('gives a signed-in learner the vote chips, the composer and each author vote', async () => {
    signIn();
    const dialog = await openPanel();
    expect(dialog.querySelector('.orb-head__meta')?.textContent).toBe(
      'Two sum · 1 comment · 3 reactions',
    );
    expect(screen.getByRole('group', { name: 'How did this land for you?' })).not.toBeNull();
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).not.toBeNull();
    expect(dialog.querySelector('.orb-comment__vote')?.textContent).toBe('Over the Top');
    expect(screen.queryByRole('button', { name: 'Sign in free' })).toBeNull();
  });

  it('casts the signed-in vote from a chip and moves the counts', async () => {
    signIn();
    mocks.setOrbitReaction.mockResolvedValue({
      ok: true,
      status: 200,
      data: { levels: levels(4), mine: 'over-the-top' },
    });
    const dialog = await openPanel();
    const chip = screen.getByRole('button', { name: /^Over the Top \(3 people\)/ });
    fireEvent.click(chip);
    await act(async () => {});
    expect(mocks.setOrbitReaction).toHaveBeenCalledWith('item', 'two-sum-sorted', 'over-the-top');
    const pressed = screen.getByRole('button', { name: /^Over the Top \(4 people\)/ });
    expect(pressed.getAttribute('aria-pressed')).toBe('true');
    expect(dialog.querySelector('.orb-react__prompt')?.textContent).toMatch(
      /You said Over the Top/,
    );
    expect(dialog.querySelector('.orb-head__meta')?.textContent).toContain('4 reactions');
  });

  it('posts a comment to the top of the thread and highlights it', async () => {
    signIn();
    mocks.postOrbitComment.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        comment: {
          id: 'c-ada',
          entityType: 'item',
          entityId: 'two-sum-sorted',
          author: { profileId: 'ada', displayName: 'Ada', avatarSeed: 'buffer' },
          reaction: null,
          body: 'Check first, then insert.',
          createdAt: '2026-09-14T12:05:00Z',
          editedAt: null,
          mine: true,
        },
        levels: levels(3),
        mine: null,
      },
    });
    await openPanel();
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    fireEvent.change(box, { target: { value: '  Check first, then insert.  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await act(async () => {});
    expect(mocks.postOrbitComment).toHaveBeenCalledWith('item', 'two-sum-sorted', {
      body: 'Check first, then insert.',
      reaction: undefined,
    });
    const rows = document.querySelectorAll('.orb-comment');
    expect(rows[0]?.getAttribute('data-comment-id')).toBe('c-ada');
    expect(rows[0]?.getAttribute('data-highlight')).toBe('true');
    expect(rows[0]?.querySelector('.orb-comment__you')?.textContent).toBe('You');
    expect((box as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Discussion — 2 comments' })).not.toBeNull();
  });

  it('keeps a plan template to comments only, even for a signed-in learner', async () => {
    signIn();
    mocks.fetchOrbit.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, entityType: 'plan_template', entityId: 'faang-90' },
    });
    const dialog = await openPanel({ entityType: 'plan_template', entityId: 'faang-90' });
    expect(screen.queryByRole('group', { name: 'How did this land for you?' })).toBeNull();
    expect(dialog.querySelector('.orb-comment__vote')).toBeNull();
    expect(dialog.querySelector('.orb-head__meta')?.textContent).toBe('Two sum · 1 comment');
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).not.toBeNull();
  });

  it('swaps the thread for the atom and back from "See who reacted"', async () => {
    signIn();
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: /See who reacted \(3\)/ }));
    const people = await screen.findByRole('region', { name: 'Who reacted' });
    expect(people.querySelector('.orb-atom')).not.toBeNull();
    expect(people.querySelector('[data-profile-id="bob"]')).not.toBeNull();
    expect(people.textContent).toContain('Bob');
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to comments' }));
    expect(screen.queryByRole('region', { name: 'Who reacted' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).not.toBeNull();
  });

  it('traps Tab inside the dialog and restores focus to the trigger on Escape', async () => {
    const dialog = await openPanel();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close discussion' }));
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], textarea, input'),
    );
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    last.focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    first.focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(first, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Discussion' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: TRIGGER }));
  });

  it('closes from the header', async () => {
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Close discussion' }));
    expect(screen.queryByRole('dialog', { name: 'Discussion' })).toBeNull();
  });

  it('closes from the header on the click, not the press', async () => {
    await openPanel();
    const close = screen.getByRole('button', { name: 'Close discussion' });
    fireEvent.pointerDown(close);
    expect(screen.getByRole('dialog', { name: 'Discussion' })).not.toBeNull();
    fireEvent.click(close);
    expect(screen.queryByRole('dialog', { name: 'Discussion' })).toBeNull();
  });

  it('waits for auth hydration before reading the orbit so identityEpoch 0 -> 1 does not double-fetch', async () => {
    mocks.auth.loading = true;
    mocks.auth.identityEpoch = 0;

    const rendered = render(<OrbitButton entityType="item" entityId="two-sum-sorted" />);
    expect(mocks.fetchOrbit).not.toHaveBeenCalled();

    mocks.auth.loading = false;
    mocks.auth.identityEpoch = 1;
    rendered.rerender(<OrbitButton entityType="item" entityId="two-sum-sorted" />);

    await screen.findByRole('button', { name: TRIGGER });
    expect(mocks.fetchOrbit).toHaveBeenCalledTimes(1);
  });

  it('closes on an outside press even when the host stops pointerdown at its scrim', async () => {
    render(
      <div data-testid="host-scrim" onPointerDown={(event) => event.stopPropagation()}>
        <OrbitButton entityType="item" entityId="two-sum-sorted" />
        <button tabIndex={0} type="button">
          Room control
        </button>
      </div>,
    );
    fireEvent.click(await screen.findByRole('button', { name: TRIGGER }));
    await screen.findByRole('dialog', { name: 'Discussion' });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Room control' }));
    expect(screen.queryByRole('dialog', { name: 'Discussion' })).toBeNull();
  });

  it('keeps a click inside the card from reaching the trigger host', async () => {
    const hostClick = vi.fn();
    render(
      <div onClick={hostClick}>
        <OrbitButton entityType="item" entityId="two-sum-sorted" />
      </div>,
    );
    fireEvent.click(await screen.findByRole('button', { name: TRIGGER }));
    const dialog = await screen.findByRole('dialog', { name: 'Discussion' });
    expect(dialog.getAttribute('tabindex')).toBe('-1');
    fireEvent.click(await screen.findByText('Store what you need, not what you have.'));
    expect(hostClick).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Discussion' })).toBe(dialog);
  });

  it('closes the phone sheet on the scrim click, not on the press', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    try {
      await openPanel();
      const scrim = document.querySelector('.orb-scrim')!;
      expect(document.querySelector('.orb-pop')?.getAttribute('data-placement')).toBe('sheet');
      fireEvent.pointerDown(scrim);
      expect(screen.getByRole('dialog', { name: 'Discussion' })).not.toBeNull();
      fireEvent.click(scrim);
      expect(screen.queryByRole('dialog', { name: 'Discussion' })).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    }
  });

  it('does not light the trigger for a vote left on a comments-only thread', async () => {
    signIn();
    mocks.fetchOrbit.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, entityType: 'plan_template', entityId: 'faang-90', mine: 'locks-in' },
    });
    render(<OrbitButton entityType="plan_template" entityId="faang-90" />);
    const trigger = await screen.findByRole('button', { name: TRIGGER });
    expect(trigger.classList.contains('orb-tool--on')).toBe(false);
  });

  it('ignores unpressed pointermove hovering and only polls anchor layout during active drags', async () => {
    const frames: FrameRequestCallback[] = [];
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb) => frames.push(cb));
    try {
      await openPanel();
      const trigger = screen.getByRole('button', { name: TRIGGER });
      // Drain initial settle frames so the anchor watcher is parked.
      act(() => {
        for (let ran = 0; ran < 50; ran += 1) frames.shift()?.(ran);
      });
      expect(frames).toHaveLength(0);

      // Passive mouse movement (buttons === 0) must not kick requestAnimationFrame.
      rafSpy.mockClear();
      fireEvent.pointerMove(window, { clientX: 120, clientY: 160, buttons: 0 });
      fireEvent.pointerMove(window, { clientX: 220, clientY: 240, buttons: 0 });
      expect(rafSpy).not.toHaveBeenCalled();

      // Active drag (buttons === 1) kicks the anchor follower.
      fireEvent.pointerMove(window, { clientX: 250, clientY: 260, buttons: 1 });
      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(frames).toHaveLength(1);
      expect(trigger).toBeTruthy();
    } finally {
      rafSpy.mockRestore();
    }
  });

  it('skips anchor polling on pointermove, wheel, and scroll in mobile sheet mode', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    try {
      await openPanel();
      rafSpy.mockClear();
      fireEvent.pointerMove(window, { clientX: 100, clientY: 120, buttons: 1 });
      fireEvent.wheel(window, { deltaY: 40 });
      fireEvent.scroll(window);
      expect(rafSpy).not.toHaveBeenCalled();
    } finally {
      rafSpy.mockRestore();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    }
  });
});

describe('OrbitReactionBar', () => {
  it('reads nothing while the orbit flag is off', async () => {
    signIn();
    mocks.flag.enabled = false;
    const { container } = render(
      <OrbitReactionBar entityType="memory_room" entityId="two-sum-sorted" label="React" />,
    );
    await act(async () => {});
    expect(container.innerHTML).toBe('');
    expect(mocks.fetchOrbit).not.toHaveBeenCalled();
  });

  it('shows a guest nothing, even on a room with comments', async () => {
    const { container } = render(
      <OrbitReactionBar entityType="memory_room" entityId="two-sum-sorted" label="React" />,
    );
    await act(async () => {});
    expect(container.innerHTML).toBe('');
  });

  it('draws the room vote from the shared orbit cache for a signed-in learner', async () => {
    signIn();
    mocks.fetchOrbit.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, entityType: 'memory_room', mine: 'over-the-top' },
    });
    render(<OrbitReactionBar entityType="memory_room" entityId="two-sum-sorted" label="React" />);
    const chip = await screen.findByRole('button', { name: /^Over the Top \(3 people\)/ });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(mocks.fetchOrbit).toHaveBeenCalledTimes(1);
  });
});
