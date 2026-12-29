/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { PegDrill } from './PegDrill';
import { NUMBER_PEGS, pegById } from './pegs';

const answers = (count: number) =>
  Object.fromEntries(NUMBER_PEGS.slice(0, count).map((peg) => [peg.id, peg.options[0]!.id]));

/** Deterministic stand-in for `Math.random`; cycles through the given values. */
function seeded(values: readonly number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length]!;
}

function start(choices: Record<string, string>, random = seeded([0.1, 0.4, 0.7, 0.2])) {
  render(<PegDrill choices={choices} random={random} />);
  const begin = screen.queryByRole('button', { name: 'Start drilling' });
  if (begin) fireEvent.click(begin);
}

function currentPeg() {
  const symbol = document.querySelector('.peg-drill__prompt-symbol')?.textContent;
  const picture = screen.queryByRole('img')?.getAttribute('aria-label');
  return NUMBER_PEGS.find((peg) =>
    symbol ? peg.symbol === symbol : peg.options[0]?.name === picture,
  )!;
}

function answerCurrent(correct = true) {
  const peg = currentPeg();
  const toPicture = Boolean(document.querySelector('.peg-drill__prompt-symbol'));
  const buttons = within(screen.getByRole('group')).getAllByRole('button');
  const right = buttons.find((button) =>
    toPicture
      ? button.getAttribute('aria-label') === peg.options[0]!.name
      : button.querySelector('.peg-drill__choice-symbol')?.textContent === peg.symbol,
  )!;
  fireEvent.click(correct ? right : buttons.find((button) => button !== right)!);
  return peg;
}

function finishRound(wrongAt: readonly number[] = []) {
  for (let index = 0; index < 10; index += 1) {
    answerCurrent(!wrongAt.includes(index));
    fireEvent.click(screen.getByRole('button', { name: index === 9 ? 'See results' : 'Next' }));
  }
}

describe('PegDrill', () => {
  it('stays shut until there are enough pictures to build a question', () => {
    render(<PegDrill choices={answers(2)} random={seeded([0.5])} />);
    expect(screen.getByText(/Answer 2 more pegs and the drill opens/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start drilling' })).toBeNull();
  });

  it('says one peg, not one pegs', () => {
    render(<PegDrill choices={answers(3)} random={seeded([0.5])} />);
    expect(screen.getByText(/Answer 1 more peg and the drill opens/)).toBeTruthy();
  });

  it('opens once the board can furnish decoys', () => {
    render(<PegDrill choices={answers(4)} random={seeded([0.5])} />);
    expect(screen.getByText(/4 of your pictures are in play/)).toBeTruthy();
  });

  it('asks for distinct picture names when personal choices would be ambiguous', () => {
    const choices = Object.fromEntries(
      NUMBER_PEGS.slice(0, 4).map((peg) => [
        peg.id,
        encodeMemoryAlphabetPersonal(peg.id, { name: 'My cat', emoji: '🐈', why: '' })!,
      ]),
    );
    render(<PegDrill choices={choices} />);
    expect(screen.getByText(/Choose at least four different picture names/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start drilling' })).toBeNull();
  });

  it('asks a question with four choices', () => {
    start(answers(6));
    const choices = within(screen.getByRole('group')).getAllByRole('button');
    expect(choices).toHaveLength(4);
    expect(document.querySelector('.peg-drill__prompt')?.textContent).toBe(
      `Which picture is ${NUMBER_PEGS[2]!.symbol}?`,
    );
  });

  it('releases hidden question artwork and keeps the current question', () => {
    const choices = answers(6);
    const random = seeded([0.1, 0.4, 0.7, 0.2]);
    const view = render(<PegDrill choices={choices} random={random} active />);
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    const prompt = document.querySelector('.peg-drill__prompt')?.textContent;
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    view.rerender(<PegDrill choices={choices} random={random} active={false} />);
    expect(view.container.querySelectorAll('.peg-plate')).toHaveLength(0);
    expect(document.querySelector('.peg-drill__prompt')?.textContent).toBe(prompt);
    view.rerender(<PegDrill choices={choices} random={random} active />);
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    expect(document.querySelector('.peg-drill__prompt')?.textContent).toBe(prompt);
  });

  it('leaves focus on the tab when the panel becomes active again', () => {
    const choices = answers(6);
    const random = seeded([0.1, 0.4, 0.7, 0.2]);
    const view = render(
      <>
        <button tabIndex={0} type="button" role="tab">
          Drill
        </button>
        <PegDrill choices={choices} random={random} active />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    expect(document.activeElement).toBe(document.querySelector('.peg-drill__prompt'));

    const tab = screen.getByRole('tab', { name: 'Drill' });
    view.rerender(
      <>
        <button tabIndex={0} type="button" role="tab">
          Drill
        </button>
        <PegDrill choices={choices} random={random} active={false} />
      </>,
    );
    tab.focus();
    // Arrowing onto the Drill tab activates its panel.
    view.rerender(
      <>
        <button tabIndex={0} type="button" role="tab">
          Drill
        </button>
        <PegDrill choices={choices} random={random} active />
      </>,
    );
    expect(document.activeElement).toBe(tab);
  });

  it('scores a right answer and says so', () => {
    start(answers(6));
    const group = screen.getByRole('group');
    const answer = NUMBER_PEGS[2]!.options[0]!;
    fireEvent.click(within(group).getByRole('button', { name: answer.name }));

    expect(screen.getByText(`Yes — ${NUMBER_PEGS[2]!.symbol} is ${answer.name}.`)).toBeTruthy();
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toBe('1/1');
    // Either way the question is now a readout, not a question.
    for (const button of within(group).getAllByRole('button')) {
      expect(button.hasAttribute('disabled')).toBe(true);
    }
  });

  it('counts what was asked, not just what was right', () => {
    start(answers(6));
    const answer = NUMBER_PEGS[2]!.options[0]!;
    const wrong = within(screen.getByRole('group'))
      .getAllByRole('button')
      .find((button) => button.getAttribute('aria-label') !== answer.name)!;
    fireEvent.click(wrong);
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toBe('0/1');
  });

  it('moves on, and re-enables the choices', () => {
    start(answers(6));
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.queryByText(/^(Yes|No) —/)).toBeNull();
    for (const button of within(screen.getByRole('group')).getAllByRole('button')) {
      expect(button.hasAttribute('disabled')).toBe(false);
    }
  });

  it('ignores a second click on the same question', () => {
    // Double-clicking must not score twice.
    start(answers(6));
    const buttons = within(screen.getByRole('group')).getAllByRole('button');
    fireEvent.click(buttons[0]!);
    fireEvent.click(buttons[1]!);
    expect(screen.getByText('right').previousSibling?.textContent).toContain('1');
  });

  it('scores once even when two answers arrive before the buttons update', () => {
    start(answers(6));
    const buttons = within(screen.getByRole('group')).getAllByRole('button');
    act(() => {
      buttons[0]!.click();
      buttons[1]!.click();
    });
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toMatch(/^[01]\/1$/);
  });

  it('answers with a digit key but leaves Ctrl/Cmd+digit to the browser', () => {
    start(answers(6));
    const first = within(screen.getByRole('group')).getAllByRole('button')[0]!;
    expect(fireEvent.keyDown(first, { key: '1', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: '1', metaKey: true })).toBe(true);
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toBe('0/0');
    expect(fireEvent.keyDown(first, { key: '1' })).toBe(false);
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toMatch(/^[01]\/1$/);
  });

  it('starts the session over on demand', () => {
    start(answers(6));
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Start the drill again' }));
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toBe('0/0');
  });

  it('names the picture in a picture-to-character question', () => {
    start(answers(6), seeded([0.8, 0.4, 0.7, 0.2]));
    const answer = NUMBER_PEGS[2]!.options[0]!;

    expect(screen.getByText('Which peg is this?')).toBeTruthy();
    expect(screen.getByRole('img', { name: answer.name })).toBeTruthy();
  });

  it('drops a stale question when the learner changes the deck', () => {
    const initial = answers(4);
    const view = render(<PegDrill choices={initial} random={seeded([0.1, 0.4, 0.7, 0.2])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    expect(screen.getByRole('group')).toBeTruthy();

    view.rerender(
      <PegDrill
        choices={{ ...initial, [NUMBER_PEGS[0]!.id]: NUMBER_PEGS[0]!.options[1]!.id }}
        random={seeded([0.1, 0.4, 0.7, 0.2])}
      />,
    );

    expect(screen.getByRole('button', { name: 'Start drilling' })).toBeTruthy();
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('localizes the locked state in French', () => {
    render(
      <MemoryAlphabetLocaleProvider language="fr">
        <PegDrill choices={answers(2)} random={seeded([0.5])} />
      </MemoryAlphabetLocaleProvider>,
    );
    expect(screen.getByText('Choisissez encore 2 repères pour ouvrir l’exercice.')).toBeTruthy();
    expect(screen.getByTestId('peg-drill').getAttribute('lang')).toBe('fr');
  });

  it('finishes after ten answers and reports accuracy and best streak', () => {
    start(answers(6));
    expect(screen.getByText('Question 1 of 10')).toBeTruthy();
    finishRound([2, 5]);

    expect(screen.getByRole('heading', { name: 'Practice complete' })).toBeTruthy();
    expect(screen.getByText('Accuracy').nextElementSibling?.textContent).toBe('80%');
    expect(screen.getByText('Best streak').nextElementSibling?.textContent).toBe('4');
    expect(screen.getByText('8/10')).toBeTruthy();
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('retries only missed subjects while keeping four genuine choices', () => {
    start(answers(6));
    const missed = currentPeg();
    finishRound([0]);
    fireEvent.click(screen.getByRole('button', { name: 'Retry missed pictures (1)' }));

    for (let index = 0; index < 10; index += 1) {
      expect(currentPeg().id).toBe(missed.id);
      const buttons = within(screen.getByRole('group')).getAllByRole('button');
      expect(buttons).toHaveLength(4);
      expect(new Set(buttons.map((button) => button.getAttribute('aria-label'))).size).toBe(4);
      answerCurrent();
      fireEvent.click(screen.getByRole('button', { name: index === 9 ? 'See results' : 'Next' }));
    }

    expect(screen.getByText('100%')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Retry missed pictures/ })).toBeNull();
  });

  it('starts a fresh full-pool round from the recap', () => {
    start(answers(6));
    finishRound();
    fireEvent.click(screen.getByRole('button', { name: 'Start a fresh round' }));
    expect(screen.getByText('Question 1 of 10')).toBeTruthy();
    expect(document.querySelector('.peg-drill__score-value')?.textContent).toBe('0/0');
    expect(screen.queryByText('Practice complete')).toBeNull();
  });

  it('moves focus through question, feedback action, and completed recap', () => {
    start(answers(6));
    expect(document.activeElement).toBe(document.querySelector('.peg-drill__prompt'));
    answerCurrent();
    expect(screen.getByRole('status').textContent).toMatch(/^Yes —/);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(document.activeElement).toBe(document.querySelector('.peg-drill__prompt'));
    for (let index = 1; index < 10; index += 1) {
      answerCurrent();
      fireEvent.click(screen.getByRole('button', { name: index === 9 ? 'See results' : 'Next' }));
    }
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Practice complete' }));
  });

  it('clears completed results and retry targets when the deck changes', () => {
    const initial = answers(4);
    const random = seeded([0.1, 0.4, 0.7, 0.2]);
    const view = render(<PegDrill choices={initial} random={random} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    finishRound([0]);
    view.rerender(<PegDrill choices={answers(6)} random={random} />);
    expect(screen.getByRole('button', { name: 'Start drilling' })).toBeTruthy();
    expect(screen.queryByText('Practice complete')).toBeNull();
    expect(screen.queryByRole('button', { name: /Retry missed pictures/ })).toBeNull();
  });

  it('localizes the session guidance in Arabic', () => {
    render(
      <MemoryAlphabetLocaleProvider language="ar">
        <PegDrill choices={answers(4)} />
      </MemoryAlphabetLocaleProvider>,
    );
    expect(screen.getByText('10 أسئلة. بلا مؤقت. خذ وقتك.')).toBeTruthy();
    expect(screen.getByTestId('peg-drill').getAttribute('dir')).toBe('rtl');
  });

  it('clearly distinguishes Number 0 from Letter O in prompts and character choices', () => {
    const zero = pegById('n0')!;
    const letterO = pegById('o')!;
    const letterD = pegById('d')!;
    const letterG = pegById('g')!;
    const ring = zero.options.find((o) => o.name === 'Ring') ?? zero.options[0]!;
    const octopus = letterO.options.find((o) => o.name === 'Octopus') ?? letterO.options[0]!;
    const dog = letterD.options.find((o) => o.name === 'Dog') ?? letterD.options[0]!;
    const gift = letterG.options.find((o) => o.name === 'Gift') ?? letterG.options[0]!;
    const mixedChoices = {
      n0: ring.id,
      o: octopus.id,
      d: dog.id,
      g: gift.id,
    };

    // Picture-to-character question: both 0 and O appear with explicit Number / Letter labels.
    const { unmount } = render(
      <PegDrill choices={mixedChoices} random={seeded([0.8, 0.0, 0.2, 0.4, 0.6])} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    const group = screen.getByRole('group');
    const zeroBtn = within(group).getByRole('button', { name: 'Peg 0 (Number)' });
    const letterOBtn = within(group).getByRole('button', { name: 'Peg O (Letter)' });
    expect(zeroBtn.querySelector('.peg-drill__choice-kind')?.textContent).toBe('Number');
    expect(letterOBtn.querySelector('.peg-drill__choice-kind')?.textContent).toBe('Letter');
    fireEvent.click(zeroBtn);
    expect(screen.getByText(`Yes — 0 is ${ring.name}.`)).toBeTruthy();
    unmount();

    // Character-to-picture question: prompt pairs the glyph with its Number / Letter tag.
    render(<PegDrill choices={mixedChoices} random={seeded([0.1, 0.0, 0.2, 0.4, 0.6])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start drilling' }));
    expect(document.querySelector('.peg-drill__prompt-symbol')?.textContent).toBe('0');
    expect(document.querySelector('.peg-drill__kind-tag')?.textContent).toBe('Number');
  });
});
