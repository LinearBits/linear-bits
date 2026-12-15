// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BIGO_CITY_CAST } from '@/surfaces/marketing/home/city/bigOCityCast';
import { CompanionPickerDialog } from './CompanionPickerDialog';
import type { CompanionSettings, CompanionSignals } from './learnCompanion';

const SETTINGS: CompanionSettings = {
  guideId: 'buffer',
  guideVoice: 'coach',
  learnerName: '',
  guideChips: true,
};

const SIGNALS: CompanionSignals = {
  firstRun: false,
  dueCount: 2,
  stepsDone: 1,
  stepsTotal: 3,
  todayMinutes: 25,
  streak: 0,
};

function renderPicker(overrides: Partial<CompanionSettings> = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <CompanionPickerDialog
      open
      settings={{ ...SETTINGS, ...overrides }}
      signals={SIGNALS}
      onClose={onClose}
      onSave={onSave}
    />,
  );
  return { onSave, onClose };
}

describe('CompanionPickerDialog', () => {
  it('lists the whole BigO City cast with the current guide checked', () => {
    renderPicker();
    const radios = screen.getAllByRole('radio', { name: /./ });
    // Cast radios plus the three voice options.
    expect(radios.filter((radio) => radio.hasAttribute('data-companion-id'))).toHaveLength(
      BIGO_CITY_CAST.length,
    );
    const buffer = screen.getByRole('radio', { name: /Buffer/ });
    expect(buffer.getAttribute('aria-checked')).toBe('true');
    expect(buffer.getAttribute('tabindex')).toBe('0');
  });

  it('moves the selection with arrow keys, one tab stop for the group', () => {
    renderPicker();
    const group = screen.getByRole('radiogroup', { name: 'BigO City guides' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: /Bitty/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /Buffer/ }).getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    // Wrapped backwards past the start to the last guide.
    expect(screen.getByRole('radio', { name: /Tya/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('previews the chosen guide’s line before anything is saved', () => {
    const { onSave } = renderPicker();
    expect(
      screen.getByText('2 reviews are due first. Your plan adds about 25 minutes.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /In character/ }));
    expect(
      screen.getByText('Some letters are fading. Let’s relight them before we add more.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Quiet/ }));
    expect(screen.getByText(/says nothing/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('commits guide, voice, name and badge choice on save', () => {
    const { onSave, onClose } = renderPicker();
    fireEvent.click(screen.getByRole('radio', { name: /Dex/ }));
    fireEvent.click(screen.getByRole('radio', { name: /In character/ }));
    fireEvent.change(screen.getByLabelText('What should they call you?'), {
      target: { value: '  Ada  ' },
    });
    fireEvent.click(screen.getByLabelText(/Show guide badges/));
    fireEvent.click(screen.getByRole('button', { name: 'Save guide' }));

    expect(onSave).toHaveBeenCalledWith({
      guideId: 'dex',
      guideVoice: 'story',
      learnerName: 'Ada',
      guideChips: false,
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('drops the draft on cancel and on Escape', () => {
    const { onSave, onClose } = renderPicker();
    fireEvent.click(screen.getByRole('radio', { name: /Dex/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps a half-finished draft across the dashboard’s re-renders', () => {
    const { rerender } = render(
      <CompanionPickerDialog
        open
        settings={{ ...SETTINGS }}
        signals={SIGNALS}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: /Dex/ }));
    // Same values, fresh object identity — exactly what the minute tick does.
    rerender(
      <CompanionPickerDialog
        open
        settings={{ ...SETTINGS }}
        signals={{ ...SIGNALS }}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole('radio', { name: /Dex/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('holds the page still behind it and hands the background back on close', () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    const { unmount } = render(
      <CompanionPickerDialog
        open
        settings={SETTINGS}
        signals={SIGNALS}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(root.hasAttribute('inert')).toBe(true);
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(root.hasAttribute('inert')).toBe(false);
    expect(root.hasAttribute('aria-hidden')).toBe(false);
    expect(document.body.style.overflow).toBe('');
    root.remove();
  });

  it('renders nothing while closed', () => {
    render(
      <CompanionPickerDialog
        open={false}
        settings={SETTINGS}
        signals={SIGNALS}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
