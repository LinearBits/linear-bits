/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PATTERN_VERSE_CHARACTERS } from './patternVerseCharacters';
import { PatternVerseCharacterGallery } from './PatternVerseCharacterGallery';

describe('PatternVerseCharacterGallery', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/pattern-verse');
  });

  it('opens one-by-one from a gallery portrait and steps with arrows', () => {
    render(<PatternVerseCharacterGallery />);

    expect(screen.getByTestId('character-gallery')).toBeTruthy();
    expect(
      [...screen.getByTestId('character-gallery').querySelectorAll('img')].every((image) =>
        image.getAttribute('src')?.endsWith('-512.webp'),
      ),
    ).toBe(true);
    expect(document.querySelectorAll('.pattern-verse-character [data-content-mark]')).toHaveLength(
      PATTERN_VERSE_CHARACTERS.length,
    );
    fireEvent.click(screen.getByRole('button', { name: 'View Bitty one by one' }));

    expect(window.location.hash).toBe('#c/bitty');
    const focus = screen.getByTestId('character-focus');
    expect(document.activeElement).toBe(focus);
    expect(focus.getAttribute('aria-label')).toBe(`Bitty, 2 of ${PATTERN_VERSE_CHARACTERS.length}`);
    expect(focus.getAttribute('data-character-id')).toBe('bitty');
    expect(focus.querySelector('.pattern-verse-focus__portrait img')?.getAttribute('src')).toBe(
      PATTERN_VERSE_CHARACTERS[1]?.portrait,
    );
    expect(focus.querySelector('.pattern-verse-focus__portrait [data-content-mark]')).toBeTruthy();
    expect(document.querySelector('.pattern-verse-filmstrip [data-content-mark]')).toBeNull();
    // Filmstrip thumbnails are small tiles: the 128px thumb, not the 1024px plate.
    expect(
      screen.getByRole('button', { name: 'Show Bitty' }).querySelector('img')?.getAttribute('src'),
    ).toMatch(/assets\/city-cast\/bitty-128\.webp$/);
    expect(screen.getByText('Character details').closest('details')?.hasAttribute('open')).toBe(
      false,
    );
    expect(screen.getByRole('button', { name: 'Show Bitty' }).getAttribute('aria-current')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next character' }));
    expect(screen.getByTestId('character-focus').getAttribute('aria-label')).toBe(
      `Dex, 3 of ${PATTERN_VERSE_CHARACTERS.length}`,
    );
    expect(window.location.hash).toBe('#c/dex');

    fireEvent.keyDown(screen.getByTestId('character-focus'), { key: 'ArrowLeft' });
    expect(screen.getByTestId('character-focus').getAttribute('aria-label')).toBe(
      `Bitty, 2 of ${PATTERN_VERSE_CHARACTERS.length}`,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Gallery' }));
    expect(screen.getByTestId('character-gallery')).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('returns to the gallery with Escape', () => {
    render(<PatternVerseCharacterGallery />);
    fireEvent.click(screen.getByRole('button', { name: 'View Bitty one by one' }));
    expect(screen.getByTestId('character-focus')).toBeTruthy();
    fireEvent.keyDown(screen.getByTestId('character-focus'), { key: 'ArrowRight' });

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('character-gallery')).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'View Bitty one by one' }),
    );
    expect(window.location.hash).toBe('');
  });

  it('leaves modified arrows and already handled keys to their existing shortcuts', () => {
    window.history.replaceState(null, '', '/learn/pattern-verse#c/bitty');
    render(<PatternVerseCharacterGallery />);
    const focus = screen.getByTestId('character-focus');

    expect(fireEvent.keyDown(focus, { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(window.location.hash).toBe('#c/bitty');
    const handled = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    fireEvent(focus, handled);
    expect(window.location.hash).toBe('#c/bitty');
  });

  it('leaves one-by-one alone when Escape closes a dialog above it', () => {
    render(<PatternVerseCharacterGallery />);
    fireEvent.click(screen.getByRole('button', { name: 'View Bitty one by one' }));
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const close = document.createElement('button');
    dialog.append(close);
    document.body.append(dialog);

    fireEvent.keyDown(close, { key: 'Escape' });
    expect(screen.getByTestId('character-focus')).toBeTruthy();
    // Focus left on the page while a modal is still up: the modal owns Escape too.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('character-focus')).toBeTruthy();

    dialog.remove();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('character-gallery')).toBeTruthy();
  });

  it('opens focus from a character hash and ignores unknown ids', () => {
    window.history.replaceState(null, '', '/learn/pattern-verse#c/leo');
    const { unmount } = render(<PatternVerseCharacterGallery />);
    const focus = screen.getByTestId('character-focus');
    expect(focus.getAttribute('data-character-id')).toBe('leo');
    expect(document.activeElement).toBe(focus);
    unmount();

    window.history.replaceState(null, '', '/learn/pattern-verse#c/not-a-cast-member');
    render(<PatternVerseCharacterGallery />);
    expect(screen.getByTestId('character-gallery')).toBeTruthy();
  });

  it('leaves section anchors in place when returning to the gallery', () => {
    window.history.replaceState(null, '', '/learn/pattern-verse#city-cast');
    render(<PatternVerseCharacterGallery />);
    expect(screen.getByTestId('character-gallery')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Gallery' }));
    expect(window.location.hash).toBe('#city-cast');
  });

  it('follows hashchange onto a character', () => {
    render(<PatternVerseCharacterGallery />);
    window.history.replaceState(null, '', '/learn/pattern-verse#c/leo');
    fireEvent(window, new Event('hashchange'));
    expect(screen.getByTestId('character-focus').getAttribute('data-character-id')).toBe('leo');
  });
});
