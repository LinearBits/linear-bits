/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const auth = vi.hoisted(() => ({
  updateMyProfile: vi.fn(async () => ({})),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    updateMyProfile: auth.updateMyProfile,
    impersonating: false,
  }),
}));

import { ProfileCharacterAvatar } from './ProfileCharacterAvatar';
import { PROFILE_CHARACTERS } from './profileCharacter';

describe('ProfileCharacterAvatar', () => {
  beforeEach(() => {
    auth.updateMyProfile.mockReset();
    auth.updateMyProfile.mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Buffer for a legacy random seed', () => {
    render(<ProfileCharacterAvatar seed="ada" name="Ada" size={48} />);
    expect(screen.getByRole('img', { name: 'Ada avatar, Buffer' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Change profile image/ })).toBeNull();
  });

  it('prioritizes the hero portrait without leaking an unsupported React prop', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      <ProfileCharacterAvatar
        seed="buffer"
        name="Ada"
        size={48}
        hero
        portraitUrl="/buffer-portrait.webp"
      />,
    );
    expect(container.querySelector('img')?.getAttribute('fetchpriority')).toBe('high');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('shows that character’s description when their avatar is hovered', () => {
    vi.useFakeTimers();
    render(<ProfileCharacterAvatar seed="buffer" name="Ada" size={48} editable />);
    fireEvent.click(screen.getByRole('button', { name: /Change profile image, currently Buffer/ }));
    const bitty = screen.getByRole('radio', { name: /Bitty/ });
    fireEvent.mouseEnter(bitty.parentElement!);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByRole('tooltip').textContent).toMatch(/zeroes and ones/);
  });

  it('opens a character popover and saves the chosen face', async () => {
    render(<ProfileCharacterAvatar seed="buffer" name="Ada" size={48} editable />);

    fireEvent.click(screen.getByRole('button', { name: /Change profile image, currently Buffer/ }));
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(PROFILE_CHARACTERS.length);
    expect(screen.getByRole('radio', { name: /Buffer/ }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: /Bitty/ }));
    await waitFor(() => {
      expect(auth.updateMyProfile).toHaveBeenCalledWith({ avatar_seed: 'bitty' });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Choose your character' })).toBeNull();
    });
  });

  it('moves the highlight with arrow keys without saving', () => {
    render(<ProfileCharacterAvatar seed="buffer" name="Ada" size={48} editable />);

    fireEvent.click(screen.getByRole('button', { name: /Change profile image/ }));
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Profile characters' }), {
      key: 'ArrowRight',
    });

    expect(screen.getByRole('radio', { name: /Bitty/ }).getAttribute('aria-checked')).toBe('true');
    expect(auth.updateMyProfile).not.toHaveBeenCalled();
  });

  it('keeps the popover open when the save fails', async () => {
    auth.updateMyProfile.mockRejectedValueOnce(new Error('offline'));
    render(<ProfileCharacterAvatar seed="buffer" name="Ada" size={48} editable />);

    fireEvent.click(screen.getByRole('button', { name: /Change profile image/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Dex/ }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not update your avatar/);
    expect(screen.getByRole('dialog', { name: 'Choose your character' })).toBeTruthy();
  });

  it('shows the next face once a failed portrait is replaced', () => {
    const { container, rerender } = render(
      <ProfileCharacterAvatar seed="buffer" name="Ada" size={48} />,
    );
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();

    rerender(<ProfileCharacterAvatar seed="bitty" name="Ada" size={48} />);

    expect(container.querySelector('img')).not.toBeNull();
  });
});
