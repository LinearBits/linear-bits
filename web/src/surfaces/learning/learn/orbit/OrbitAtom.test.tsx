// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { OrbitElectron, OrbitSnapshot } from '@/platform';
import { ORBIT_MAX_PER_SHELL, OrbitAtom } from './OrbitAtom';

vi.mock('@/shell/ProfileCharacterAvatar', () => ({
  ProfileCharacterAvatar: ({ seed }: { seed: string }) => <span data-seed={seed} />,
}));

function electron(
  id: string,
  reaction: OrbitElectron['reaction'],
  excerpt?: string,
): OrbitElectron {
  return {
    profileId: id,
    displayName: id.toUpperCase(),
    avatarSeed: `seed-${id}`,
    reaction,
    reactedAt: '2026-09-14T12:00:00Z',
    commentId: excerpt ? `c-${id}` : null,
    excerpt: excerpt ?? null,
  };
}

function snapshot(electrons: OrbitElectron[], mine: OrbitSnapshot['mine'] = null): OrbitSnapshot {
  const count = (reaction: string) => electrons.filter((e) => e.reaction === reaction).length;
  return {
    entityType: 'item',
    entityId: 'two-sum-sorted',
    levels: (['locks-in', 'over-the-top', 'hard-to-picture'] as const).map((reaction) => ({
      reaction,
      count: count(reaction),
    })),
    electrons,
    overflow: {},
    mine,
    comments: [],
    nextBefore: null,
    nextBeforeId: null,
    commentCount: 0,
    canModerate: false,
  };
}

afterEach(cleanup);

describe('OrbitAtom', () => {
  it('draws one ring per vote, innermost first, with the shell counts', () => {
    const { container } = render(
      <OrbitAtom
        snapshot={snapshot([electron('ada', 'over-the-top'), electron('bob', 'over-the-top')])}
      />,
    );
    const rings = container.querySelectorAll('.orb-atom__ring');
    expect([...rings].map((ring) => ring.getAttribute('data-shell'))).toEqual([
      'locks-in',
      'over-the-top',
      'hard-to-picture',
    ]);
    expect(rings[0]!.classList.contains('orb-atom__ring--empty')).toBe(true);
    expect(rings[1]!.classList.contains('orb-atom__ring--empty')).toBe(false);
    expect(screen.getByRole('group', { name: /^Reactions:/ }).getAttribute('aria-label')).toBe(
      'Reactions: Clicks 0, Over the Top 2, Fuzzy 0',
    );
    expect(
      screen.getByRole('button', { name: /^Over the Top:/ }).querySelector('b')?.textContent,
    ).toBe('2');
  });

  it('places each person on their shell and marks the viewer', () => {
    const { container } = render(
      <OrbitAtom
        snapshot={snapshot(
          [electron('ada', 'locks-in', 'clean'), electron('bob', 'hard-to-picture')],
          'locks-in',
        )}
        viewerId="ada"
      />,
    );
    const faces = container.querySelectorAll('.orb-atom__electron');
    expect(faces).toHaveLength(2);
    const ada = screen.getByRole('button', { name: /ADA · Clicks: clean/ });
    expect(ada.getAttribute('aria-current')).toBe('true');
    expect(ada.classList.contains('orb-atom__electron--mine')).toBe(true);
    expect(ada.querySelector('[data-seed="seed-ada"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'BOB · Fuzzy' }).getAttribute('aria-current')).toBe(
      null,
    );
  });

  it('collapses a crowded shell into a +N pill', () => {
    const many = Array.from({ length: ORBIT_MAX_PER_SHELL + 3 }, (_, i) =>
      electron(`p${i}`, 'over-the-top'),
    );
    const { container } = render(<OrbitAtom snapshot={snapshot(many)} />);
    expect(container.querySelectorAll('.orb-atom__electron')).toHaveLength(ORBIT_MAX_PER_SHELL);
    expect(container.querySelector('.orb-atom__more')?.textContent).toBe('+3');
  });

  it('counts the reactors the server left out of the face page in the +N pill', () => {
    const many = Array.from({ length: ORBIT_MAX_PER_SHELL + 3 }, (_, i) =>
      electron(`p${i}`, 'locks-in'),
    );
    const base = snapshot(many);
    const { container } = render(
      <OrbitAtom
        snapshot={{
          ...base,
          levels: base.levels.map((level) =>
            level.reaction === 'locks-in' ? { ...level, count: many.length + 40 } : level,
          ),
          overflow: { 'locks-in': 40 },
        }}
      />,
    );
    const pill = container.querySelector('.orb-atom__more[data-shell="locks-in"]');
    expect(pill?.textContent).toBe('+43');
    expect(pill?.getAttribute('aria-label')).toBe('43 more on Clicks');
  });

  it('shows a +N pill for a shell whose faces all fit but the server counted more', () => {
    const base = snapshot([electron('ada', 'hard-to-picture')]);
    const { container } = render(
      <OrbitAtom snapshot={{ ...base, overflow: { 'hard-to-picture': 5 } }} />,
    );
    expect(container.querySelector('.orb-atom__more')?.textContent).toBe('+5');
  });

  it('hands a clicked face back to the host', () => {
    const onPick = vi.fn();
    render(
      <OrbitAtom
        snapshot={snapshot([electron('ada', 'hard-to-picture', 'ouch')])}
        onPickElectron={onPick}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /ADA · Fuzzy/ }));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ profileId: 'ada', commentId: 'c-ada' }),
    );
  });

  it('marks the focused shell so CSS can dim the rest', () => {
    const { container } = render(
      <OrbitAtom
        snapshot={snapshot([electron('ada', 'hard-to-picture')])}
        focusShell="hard-to-picture"
      />,
    );
    expect(container.querySelector('.orb-atom')?.getAttribute('data-focus')).toBe(
      'hard-to-picture',
    );
    expect(
      container.querySelector('.orb-atom__carousel[data-shell="hard-to-picture"]'),
    ).not.toBeNull();
  });

  it('reports a hovered face so the matching shell can light up', () => {
    const onFocus = vi.fn();
    render(<OrbitAtom snapshot={snapshot([electron('ada', 'locks-in')])} onFocusShell={onFocus} />);
    fireEvent.mouseOver(screen.getByRole('button', { name: 'ADA · Clicks' }));
    expect(onFocus).toHaveBeenCalledWith('locks-in');
    fireEvent.mouseLeave(screen.getByRole('group', { name: /^Reactions:/ }));
    expect(onFocus).toHaveBeenCalledWith(null);
  });

  it('draws the keys as plain counts for a signed-out viewer', () => {
    const onPick = vi.fn();
    const { container } = render(
      <OrbitAtom
        snapshot={snapshot([electron('ada', 'over-the-top'), electron('bob', 'over-the-top')])}
        readOnly
        onPickShell={onPick}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Over the Top:/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Reaction counts' })).not.toBeNull();
    const key = container.querySelector('.orb-atom__key[data-shell="over-the-top"]');
    expect(key?.tagName).toBe('SPAN');
    expect(key?.classList.contains('orb-atom__key--readonly')).toBe(true);
    expect(key?.getAttribute('aria-label')).toBe('Over the Top: 2 learners');
    expect(key?.getAttribute('aria-pressed')).toBeNull();
    expect(key?.querySelector('b')?.textContent).toBe('2');
    fireEvent.click(key!);
    expect(onPick).not.toHaveBeenCalled();
    // Faces still open their comment: that is reading, not voting.
    expect(screen.getByRole('button', { name: 'ADA · Over the Top' })).not.toBeNull();
  });

  it('picks a shell from the key on that ring', () => {
    const onPick = vi.fn();
    render(
      <OrbitAtom snapshot={snapshot([electron('ada', 'hard-to-picture')])} onPickShell={onPick} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Over the Top:/ }));
    expect(onPick).toHaveBeenCalledWith('over-the-top');
  });
});
