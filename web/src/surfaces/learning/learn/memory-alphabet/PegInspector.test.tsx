/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { PegInspector } from './PegInspector';
import { pegById } from './pegs';
import { STORY_WORLDS } from './storyWorlds';

const nine = pegById('n9')!;
const umbrella = nine.options[0]!;
const balloon = nine.options[1]!;

function renderInspector(
  chosenId?: string,
  position = { index: 8, total: 35 },
  random = () => 0,
  language?: MemoryAlphabetLanguage,
) {
  const onChoose = vi.fn();
  const onClear = vi.fn();
  const onStep = vi.fn();
  const inspector = (
    <PegInspector
      peg={nine}
      chosenId={chosenId}
      onChoose={onChoose}
      onClear={onClear}
      onStep={onStep}
      position={position}
      random={random}
    />
  );
  render(
    language ? (
      <MemoryAlphabetLocaleProvider language={language}>{inspector}</MemoryAlphabetLocaleProvider>
    ) : (
      inspector
    ),
  );
  return { onChoose, onClear, onStep };
}

describe('PegInspector', () => {
  it('hands a new focus request to the checked picture, not the first one', () => {
    const props = {
      peg: nine,
      chosenId: balloon.id,
      onChoose: vi.fn(),
      onClear: vi.fn(),
      onStep: vi.fn(),
      position: { index: 8, total: 35 },
      random: () => 0,
    };
    const view = render(<PegInspector {...props} focusPickerToken={0} />);
    view.rerender(<PegInspector {...props} focusPickerToken={1} />);
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: balloon.name }));
  });

  it('offers every stock picture, named', () => {
    renderInspector(undefined);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(nine.options.length);
    for (const option of nine.options) expect(screen.getByText(option.name)).toBeTruthy();
  });

  it('filters a number to a coherent story collection and keeps shuffle inside it', () => {
    const onChoose = vi.fn();
    render(
      <PegInspector
        peg={nine}
        chosenId={undefined}
        onChoose={onChoose}
        onClear={vi.fn()}
        onStep={vi.fn()}
        position={{ index: 9, total: 10 }}
        compact={{
          searchLabel: 'Find a picture',
          emptyLabel: 'No pictures',
          detailsLabel: 'My memory',
        }}
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Picture collection' }), {
      target: { value: STORY_WORLDS[0]!.id },
    });
    const matching = nine.options.find((option) => option.id === STORY_WORLDS[0]!.choices.n9)!;
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.getByRole('radio', { name: matching.name })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Surprise me/ }));
    expect(onChoose).toHaveBeenCalledWith('n9', matching.id);
    fireEvent.change(screen.getByRole('combobox', { name: 'Picture collection' }), {
      target: { value: 'everyday' },
    });
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    expect(screen.queryByRole('radio', { name: matching.name })).toBeNull();
  });
  it('shows the peg as unanswered until something is picked', () => {
    renderInspector(undefined);
    expect(screen.getByText('Nothing chosen yet')).toBeTruthy();
    // No pre-selection: the learner's own pick is the only thing that ever
    // lands in storage.
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.getAttribute('aria-checked')).toBe('false');
    }
  });

  it('reports the pick to the caller rather than holding it locally', () => {
    const { onChoose } = renderInspector(undefined);
    fireEvent.click(screen.getByRole('radio', { name: umbrella.name }));
    expect(onChoose).toHaveBeenCalledWith('n9', umbrella.id);
  });

  it('shows the chosen picture and explains why it fits', () => {
    renderInspector(umbrella.id);
    expect(screen.getByRole('heading', { name: umbrella.name })).toBeTruthy();
    expect(screen.getByText(umbrella.why)).toBeTruthy();
    const system = screen.getByText('Looks like');
    expect(system.getAttribute('title')).toBe(umbrella.why);
    expect(screen.getByRole('radio', { name: umbrella.name }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('takes the picture back off when the chosen one is clicked again', () => {
    // One click to undo a mis-pick, rather than hunting for the clear button.
    const { onClear, onChoose } = renderInspector(umbrella.id);
    fireEvent.click(screen.getByRole('radio', { name: umbrella.name }));
    expect(onClear).toHaveBeenCalledWith('n9');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('swaps straight to another picture', () => {
    const { onChoose } = renderInspector(umbrella.id);
    fireEvent.click(screen.getByRole('radio', { name: balloon.name }));
    expect(onChoose).toHaveBeenCalledWith('n9', balloon.id);
  });

  it('clears from the detail button', () => {
    const { onClear } = renderInspector(umbrella.id);
    fireEvent.click(screen.getByRole('button', { name: /Clear the picture chosen for 9/ }));
    expect(onClear).toHaveBeenCalledWith('n9');
  });

  it('hides the clear button while the peg is still open', () => {
    renderInspector(undefined);
    expect(screen.queryByRole('button', { name: /Clear the picture/ })).toBeNull();
  });

  it('walks the picker with the arrow keys, as role=radiogroup promises', () => {
    renderInspector(undefined);
    const group = screen.getByRole('radiogroup');
    const radios = screen.getAllByRole('radio');

    // Roving tabindex: the picker is one tab stop, the arrows move inside it.
    expect(radios[0]!.getAttribute('tabindex')).toBe('0');
    expect(radios[1]!.getAttribute('tabindex')).toBe('-1');

    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(radios[1]!.getAttribute('tabindex')).toBe('0');

    // Three across, so down is a whole row.
    fireEvent.keyDown(group, { key: 'ArrowDown' });
    expect(radios[4]!.getAttribute('tabindex')).toBe('0');

    fireEvent.keyDown(group, { key: 'End' });
    expect(radios[radios.length - 1]!.getAttribute('tabindex')).toBe('0');

    // Wraps rather than dead-ending at the last picture.
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(radios[0]!.getAttribute('tabindex')).toBe('0');
  });

  it('starts the roving focus on the picture already chosen', () => {
    renderInspector(balloon.id);
    const radios = screen.getAllByRole('radio');
    expect(radios[1]!.getAttribute('tabindex')).toBe('0');
    expect(radios[0]!.getAttribute('tabindex')).toBe('-1');
  });

  it('restarts the roving stop on the picture chosen for a newly shown peg', () => {
    const zed = pegById('z')!;
    const props = {
      onChoose: vi.fn(),
      onClear: vi.fn(),
      onStep: vi.fn(),
      position: { index: 8, total: 35 },
    };
    const { rerender } = render(<PegInspector peg={nine} chosenId={undefined} {...props} />);
    expect(screen.getAllByRole('radio')[0]!.getAttribute('tabindex')).toBe('0');

    rerender(<PegInspector peg={zed} chosenId={zed.options[2]!.id} {...props} />);
    const radios = screen.getAllByRole('radio');
    expect(radios[2]!.getAttribute('tabindex')).toBe('0');
    expect(radios[0]!.getAttribute('tabindex')).toBe('-1');
  });

  it('does not pull focus into the picker after a key that went nowhere', () => {
    const zed = pegById('z')!;
    const props = {
      onChoose: vi.fn(),
      onClear: vi.fn(),
      onStep: vi.fn(),
      position: { index: 8, total: 35 },
    };
    const { rerender } = render(<PegInspector peg={nine} chosenId={undefined} {...props} />);
    // Home on the first picture: the stop is already there.
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'Home' });
    const board = document.createElement('button');
    document.body.append(board);
    board.focus();

    rerender(<PegInspector peg={zed} chosenId={zed.options[2]!.id} {...props} />);
    expect(document.activeElement).toBe(board);
    board.remove();
  });

  it('steps to the pegs either side, and stops at the ends', () => {
    const { onStep } = renderInspector(undefined, { index: 0, total: 35 });
    expect(screen.getByRole('button', { name: 'Previous peg' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next peg' }));
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it('disables the forward step on the last peg', () => {
    renderInspector(undefined, { index: 34, total: 35 });
    expect(screen.getByRole('button', { name: 'Next peg' }).hasAttribute('disabled')).toBe(true);
  });

  it('picks for you when nothing jumps out', () => {
    const { onChoose } = renderInspector(undefined, { index: 8, total: 35 }, () => 0);
    fireEvent.click(screen.getByRole('button', { name: /Surprise me/ }));
    expect(onChoose).toHaveBeenCalledWith('n9', nine.options[0]!.id);
  });

  it('never surprises you with the picture already showing', () => {
    // A shuffle that can land where you already were reads as broken, and the
    // reason to press it is that the current answer is not working.
    const { onChoose } = renderInspector(umbrella.id, { index: 8, total: 35 }, () => 0);
    fireEvent.click(screen.getByRole('button', { name: /Surprise me/ }));
    expect(onChoose).toHaveBeenCalledWith('n9', balloon.id);
  });

  it('localizes compact controls while preserving English option names', () => {
    renderInspector(umbrella.id, { index: 8, total: 35 }, () => 0, 'es');
    expect(screen.getByRole('button', { name: 'Asociación siguiente' })).toBeTruthy();
    expect(screen.getByText('Se parece a')).toBeTruthy();
    expect(screen.getByRole('heading', { name: umbrella.name }).getAttribute('lang')).toBe('en');
  });

  it('eagerly swaps the large compact preview image element without retaining the prior peg on D -> O -> G', () => {
    const dPeg = pegById('d')!;
    const oPeg = pegById('o')!;
    const gPeg = pegById('g')!;
    const compact = {
      searchLabel: 'Find a picture',
      emptyLabel: 'No pictures',
      detailsLabel: 'My memory',
    };
    const common = {
      onChoose: vi.fn(),
      onClear: vi.fn(),
      onStep: vi.fn(),
      compact,
    };

    const { rerender } = render(
      <PegInspector
        peg={dPeg}
        chosenId={dPeg.options[0]!.id}
        position={{ index: 13, total: 36 }}
        {...common}
      />,
    );
    const preview = screen.getByTestId('peg-picker-preview');
    const firstImg = preview.querySelector('.peg-art__drawing--cinematic image');
    expect(firstImg?.getAttribute('href')).toBeTruthy();

    rerender(
      <PegInspector
        peg={oPeg}
        chosenId={oPeg.options[0]!.id}
        position={{ index: 24, total: 36 }}
        {...common}
      />,
    );
    const secondImg = preview.querySelector('.peg-art__drawing--cinematic image');
    expect(secondImg).not.toBe(firstImg);
    expect(secondImg?.getAttribute('href')).toBeTruthy();
    expect(
      preview.querySelector('.peg-art__drawing--cinematic')?.getAttribute('data-memory-scene'),
    ).toBe(oPeg.options[0]!.id);

    rerender(
      <PegInspector
        peg={gPeg}
        chosenId={gPeg.options[0]!.id}
        position={{ index: 16, total: 36 }}
        {...common}
      />,
    );
    const thirdImg = preview.querySelector('.peg-art__drawing--cinematic image');
    expect(thirdImg).not.toBe(secondImg);
    expect(thirdImg?.getAttribute('href')).toBeTruthy();
    expect(
      preview.querySelector('.peg-art__drawing--cinematic')?.getAttribute('data-memory-scene'),
    ).toBe(gPeg.options[0]!.id);
  });
});
