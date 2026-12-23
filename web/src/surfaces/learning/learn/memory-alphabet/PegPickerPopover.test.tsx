/** @vitest-environment happy-dom */
import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { PegPickerPopover, pegPickerVerticalLayout } from './PegPickerPopover';
import { pegById } from './pegs';

const peg = pegById('n9')!;
const first = peg.options[0]!;
const second = peg.options[1]!;

function setup({
  disabled = false,
  language = 'en' as MemoryAlphabetLanguage,
  position = { index: 9, total: 36 },
} = {}) {
  const onChoose = vi.fn();
  const onClear = vi.fn();
  const onSaveHook = vi.fn();
  const onStep = vi.fn();
  function Harness() {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [open, setOpen] = useState(false);
    const [chosenId, setChosenId] = useState<string | undefined>(first.id);
    return (
      <MemoryAlphabetLocaleProvider language={language}>
        <button
          tabIndex={0}
          type="button"
          onClick={(event) => {
            setAnchor(event.currentTarget);
            setOpen(true);
          }}
        >
          Open pictures
        </button>
        <button tabIndex={0} type="button">
          Outside
        </button>
        <PegPickerPopover
          peg={peg}
          chosenId={chosenId}
          open={open}
          onOpenChange={setOpen}
          anchor={anchor}
          disabled={disabled}
          onChoose={(pegId, optionId) => {
            onChoose(pegId, optionId);
            setChosenId(optionId);
          }}
          onClear={(pegId) => {
            onClear(pegId);
            setChosenId(undefined);
          }}
          onStep={onStep}
          position={position}
          onSaveHook={onSaveHook}
        />
      </MemoryAlphabetLocaleProvider>
    );
  }
  const rendered = render(<Harness />);
  const trigger = screen.getByRole('button', { name: 'Open pictures' });
  trigger.focus();
  fireEvent.click(trigger);
  return { ...rendered, trigger, onChoose, onClear, onSaveHook, onStep };
}

describe('picker viewport layout', () => {
  it('uses a centered dialog when neither side of the clicked card has room', () => {
    const layout = pegPickerVerticalLayout({ top: 350, bottom: 463 }, 720);
    expect(layout.maxHeight).toBe(640);
    expect(layout.height).toBe('auto');
    expect(layout.top).toBe(40);
    expect(layout.top + layout.maxHeight).toBeLessThanOrEqual(708);
  });

  it('keeps the dialog beside the card when a full panel fits and bounds short viewports', () => {
    expect(pegPickerVerticalLayout({ top: 20, bottom: 60 }, 900).top).toBe(70);
    expect(pegPickerVerticalLayout({ top: 662, bottom: 706 }, 720).top).toBe(12);
    for (const anchor of [
      { top: 50, bottom: 100 },
      { top: 1000, bottom: 1100 },
      { top: -200, bottom: -100 },
    ]) {
      const layout = pegPickerVerticalLayout(anchor, 320);
      expect(layout.top).toBeGreaterThanOrEqual(12);
      expect(layout.top + layout.maxHeight).toBeLessThanOrEqual(308);
    }
  });
});

describe('PegPickerPopover', () => {
  it('provides previous and next symbol controls with correct boundaries', async () => {
    const firstRender = setup({ position: { index: 0, total: 36 } });
    await screen.findByRole('dialog');
    expect(screen.getByRole('button', { name: 'Previous peg' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next peg' }));
    expect(firstRender.onStep).toHaveBeenCalledWith(1);
    firstRender.unmount();
    const lastRender = setup({ position: { index: 35, total: 36 } });
    await screen.findByRole('dialog');
    expect(screen.getByRole('button', { name: 'Next peg' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Previous peg' }));
    expect(lastRender.onStep).toHaveBeenCalledWith(-1);
  });

  it('opens a labelled portalled dialog and focuses the chosen picture', async () => {
    const { container } = setup();
    const dialog = await screen.findByRole('dialog', { name: 'Choose a picture for 9' });
    expect(container.contains(dialog)).toBe(false);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]));
    expect(screen.getAllByRole('radio')).toHaveLength(peg.options.length);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('closes on Escape and restores focus to the opening card', async () => {
    const { trigger } = setup();
    await screen.findByRole('dialog');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('ignores inside pointers and closes on an outside pointer', async () => {
    setup();
    const dialog = await screen.findByRole('dialog');
    fireEvent.pointerDown(screen.getByRole('searchbox'));
    expect(screen.getByRole('dialog')).toBe(dialog);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('moves a full four-picture row vertically in the compact picker', async () => {
    setup();
    await screen.findByRole('dialog');
    const radios = screen.getAllByRole('radio');
    await waitFor(() => expect(document.activeElement).toBe(radios[0]));
    fireEvent.keyDown(radios[0]!, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toBe(radios[4]));
    fireEvent.keyDown(radios[4]!, { key: 'ArrowUp' });
    await waitFor(() => expect(document.activeElement).toBe(radios[0]));
    expect(screen.getByText(first.why).closest('.peg-inspector__meaning')).toBeTruthy();
    expect(screen.getByTestId('peg-picker-preview')).toBeTruthy();
    expect(screen.getByTestId('peg-picker-preview').closest('.peg-picker-layout')).toBeTruthy();
    expect(
      screen.getByTestId('peg-picker-preview').querySelector('.peg-inspector__stage'),
    ).toBeTruthy();
    expect(
      screen.getByTestId('peg-picker-preview').querySelector('.peg-picker-preview__card'),
    ).toBeTruthy();
    fireEvent.pointerEnter(radios[1]!);
    expect(screen.getByRole('heading', { name: second.name })).toBeTruthy();
  });

  it('filters stock pictures and uses arrow keys within the filtered choices', async () => {
    const { onChoose } = setup();
    await screen.findByRole('dialog');
    const input = screen.getByRole('searchbox', { name: 'Find a picture' });
    fireEvent.change(input, { target: { value: second.why } });
    const radio = screen.getByRole('radio');
    expect(radio.textContent).toContain(second.name);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(radio);
    fireEvent.keyDown(radio, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(radio);
    fireEvent.click(radio);
    expect(onChoose).toHaveBeenCalledWith(peg.id, second.id);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('keeps a useful custom-picture path when search has no matches', async () => {
    setup();
    await screen.findByRole('dialog');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz-no-such-picture' } });
    expect(screen.queryByRole('radio')).toBeNull();
    expect(
      screen
        .getAllByRole('status')
        .some((status) => status.textContent?.includes('No matching pictures')),
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Your own picture & memory connection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Make your own picture' }));
    expect(screen.getByRole('textbox', { name: 'Picture name' })).toBeTruthy();
  });

  it('keeps custom picture and hook editing collapsed until requested', async () => {
    const { onChoose, onSaveHook } = setup();
    await screen.findByRole('dialog');
    expect(screen.queryByRole('textbox', { name: 'What I want to remember' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Your own picture & memory connection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Make your own picture' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Picture name' }), {
      target: { value: 'My blue bicycle' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use my picture' }));
    expect(onChoose).toHaveBeenCalledWith(peg.id, expect.stringContaining('custom:v1:'));
    fireEvent.change(screen.getByRole('textbox', { name: 'What I want to remember' }), {
      target: { value: 'Bring my notebook' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'My vivid connection' }), {
      target: { value: 'My bicycle rings its notebook bell.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Keep this connection' }));
    expect(onSaveHook).toHaveBeenCalledWith(peg.id, {
      text: 'Bring my notebook',
      scene: 'My bicycle rings its notebook bell.',
    });
  });

  it('traps Tab at the dialog ends and leaves the close button usable while disabled', async () => {
    const { onChoose, onClear, trigger } = setup({ disabled: true });
    const dialog = await screen.findByRole('dialog');
    const close = within(dialog).getByRole('button', { name: 'Close picture picker' });
    await waitFor(() => expect(document.activeElement).toBe(close));
    fireEvent.click(screen.getAllByRole('radio')[1]!);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();
    fireEvent.keyDown(close, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('uses the localized title and mirrors horizontal keyboard navigation in Arabic', async () => {
    setup({ language: 'ar' });
    const dialog = await screen.findByRole('dialog', { name: 'اختر صورة للرمز 9' });
    expect(dialog.getAttribute('dir')).toBe('rtl');
    const radios = screen.getAllByRole('radio');
    await waitFor(() => expect(document.activeElement).toBe(radios[0]));
    fireEvent.keyDown(radios[0]!, { key: 'ArrowLeft' });
    await waitFor(() => expect(document.activeElement).toBe(radios[1]));
  });

  it('keeps a near-edge anchor inside the horizontal viewport', async () => {
    const anchor = document.createElement('button');
    document.body.append(anchor);
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({
      x: 990,
      y: 40,
      left: 990,
      right: 1020,
      top: 40,
      bottom: 70,
      width: 30,
      height: 30,
      toJSON: () => ({}),
    });
    const { unmount } = render(
      <PegPickerPopover
        open
        onOpenChange={vi.fn()}
        anchor={anchor}
        peg={peg}
        chosenId={undefined}
        onChoose={vi.fn()}
        onClear={vi.fn()}
        onStep={vi.fn()}
        position={{ index: 9, total: 36 }}
      />,
    );
    const dialog = await screen.findByRole('dialog');
    const left = Number.parseFloat(dialog.style.left);
    const width = Number.parseFloat(dialog.style.width);
    expect(left).toBeGreaterThanOrEqual(12);
    expect(left + width).toBeLessThanOrEqual(window.innerWidth - 12);
    unmount();
    anchor.remove();
  });
});
