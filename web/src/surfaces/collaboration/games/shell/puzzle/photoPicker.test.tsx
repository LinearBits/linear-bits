/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { GamesLocaleProvider } from '../locale';
import { GAME_LOCALE_KEY } from '../locale/types';
import { PhotoPicker } from './photoPicker';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

function renderPicker(onPick: (picture: unknown) => void = vi.fn()) {
  return render(
    <GamesLocaleProvider>
      <PhotoPicker prompt="Pick a picture" onPick={onPick} />
    </GamesLocaleProvider>,
  );
}

const GALLERY_KEY = 'lb.erp.games.puzzle-gallery.v1';
const pixel = 'data:image/png;base64,iVBORw0KGgo=';

function seed(names: string[]) {
  localStorage.setItem(
    GALLERY_KEY,
    JSON.stringify(
      names.map((name, i) => ({
        id: `img-${i}`,
        name,
        dataUrl: pixel,
        createdAt: 1_700_000_000_000,
      })),
    ),
  );
}

function deletePhoto(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
  const dialog = screen.getByRole('alertdialog', { name: 'Delete this photo?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete photo' }));
}

describe('PhotoPicker', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('plays a saved photo', () => {
    seed(['Beach']);
    const onPick = vi.fn();
    renderPicker(onPick);

    fireEvent.click(screen.getByRole('button', { name: /^Beach/ }));

    expect(onPick).toHaveBeenCalledWith({ id: 'img-0', name: 'Beach', art: pixel });
  });

  it('focuses the next saved photo after a delete, then Add a photo', () => {
    seed(['Beach', 'Forest']);
    renderPicker();

    deletePhoto('Beach');
    expect(screen.queryByRole('button', { name: /^Beach/ })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Forest/ }));

    deletePhoto('Forest');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Add a photo/ }));
    expect(localStorage.getItem(GALLERY_KEY)).toBe('[]');
  });

  it('keeps focus on the photo when the delete is cancelled', () => {
    seed(['Beach']);
    renderPicker();
    const trash = screen.getByRole('button', { name: 'Delete Beach' });
    trash.focus();
    fireEvent.click(trash);

    const dialog = screen.getByRole('alertdialog', { name: 'Delete this photo?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('button', { name: /^Beach/ })).toBeTruthy();
    expect(document.activeElement).toBe(trash);
  });

  it('speaks the arcade language, right to left in the delete prompt', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    seed(['Beach']);
    renderPicker();

    expect(screen.getByRole('button', { name: /أضف صورة/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /قطة في الحديقة/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'حذف Beach' }));

    const dialog = screen.getByRole('alertdialog', { name: 'حذف هذه الصورة؟' });
    expect(dialog.getAttribute('dir')).toBe('rtl');
    expect(dialog.textContent).toContain('«Beach»');
    expect(within(dialog).getByRole('button', { name: 'إلغاء' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'حذف الصورة' }));
    expect(screen.queryByRole('button', { name: /^Beach/ })).toBeNull();
  });
});
