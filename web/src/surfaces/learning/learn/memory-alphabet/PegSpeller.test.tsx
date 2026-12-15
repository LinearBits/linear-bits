/** @vitest-environment happy-dom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { PegSpeller } from './PegSpeller';
import { SPELL_LIMIT, pegById, spellWithPegs } from './pegs';

const zed = pegById('z')!;
const anchorPeg = pegById('a')!;
const zap = zed.options[0]!;
const anchor = anchorPeg.options[0]!;

describe('spellWithPegs', () => {
  it('maps letters and digits to their peg, case-insensitively', () => {
    const spelled = spellWithPegs('za', { z: zap.id });
    expect(spelled.map((entry) => entry.char)).toEqual(['Z', 'A']);
    expect(spelled[0]!.option?.name).toBe(zap.name);
    // A peg with no answer still comes back, so the strip can show the gap
    // rather than quietly dropping the character.
    expect(spelled[1]!.peg?.id).toBe('a');
    expect(spelled[1]!.option).toBeUndefined();
  });

  it('supports zero while leaving spaces and punctuation bare', () => {
    const spelled = spellWithPegs('0 !', {});
    expect(spelled[0]!.peg?.id).toBe('n0');
    expect(spelled.slice(1).every((entry) => entry.peg === undefined)).toBe(true);
    expect(spelled.map((entry) => entry.char)).toEqual(['0', ' ', '!']);
  });

  it('caps the strip so a paste cannot flood it', () => {
    expect(spellWithPegs('a'.repeat(200), {})).toHaveLength(SPELL_LIMIT);
  });

  it('keys repeats apart', () => {
    const keys = spellWithPegs('aaa', {}).map((entry) => entry.key);
    expect(new Set(keys).size).toBe(3);
  });
});

describe('PegSpeller', () => {
  it('releases hidden word artwork and keeps the typed word', () => {
    const props = { choices: { z: zap.id, a: anchor.id }, onSelect: vi.fn() };
    const view = render(<PegSpeller {...props} active />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'za' } });
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    view.rerender(<PegSpeller {...props} active={false} />);
    expect(view.container.querySelectorAll('.peg-plate')).toHaveLength(0);
    expect((screen.getByLabelText('Spell it out') as HTMLInputElement).value).toBe('za');
    view.rerender(<PegSpeller {...props} active />);
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('Spell it out') as HTMLInputElement).value).toBe('za');
  });

  it('invites input before anything is typed', () => {
    render(<PegSpeller choices={{}} onSelect={vi.fn()} />);
    expect(screen.getByText(/Type a name or a number/)).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('reads a word back in the pictures the learner chose', () => {
    render(<PegSpeller choices={{ z: zap.id, a: anchor.id }} onSelect={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'za' } });

    const strip = screen.getByRole('list');
    expect(within(strip).getByRole('img', { name: `Z is ${zap.name}` })).toBeTruthy();
    expect(within(strip).getByRole('img', { name: `A is ${anchor.name}` })).toBeTruthy();
    expect(screen.getByText(/Every character has a picture/)).toBeTruthy();
  });

  it('counts the gaps and offers to fill them', () => {
    const onSelect = vi.fn();
    render(<PegSpeller choices={{ z: zap.id }} onSelect={onSelect} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'zac' } });

    expect(screen.getByText('2 pictures still missing — click a ? to fill it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^A has no picture yet/ }));
    // The rest of the word rides along, so answering A walks to C rather than
    // to the next gap on the board.
    expect(onSelect).toHaveBeenCalledWith('a', ['a', 'c']);
  });

  it('queues each missing peg once, however often the letter repeats', () => {
    // "BOOK" must not queue O twice — the second entry would already be filled.
    const onSelect = vi.fn();
    render(<PegSpeller choices={{}} onSelect={onSelect} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'book' } });

    expect(screen.getByText('3 pictures still missing — click a ? to fill it.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /has no picture yet/ })[0]!);
    expect(onSelect).toHaveBeenCalledWith('b', ['b', 'o', 'k']);
  });

  it('says one picture, not one pictures', () => {
    render(<PegSpeller choices={{}} onSelect={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'a' } });
    expect(screen.getByText('1 picture still missing — click a ? to fill it.')).toBeTruthy();
  });

  it('shows an unmapped character without offering to fill it', () => {
    render(<PegSpeller choices={{}} onSelect={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: '!' } });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('!')).toBeTruthy();
  });

  it('offers to fill a missing zero and spells with personal pictures', () => {
    const onSelect = vi.fn();
    const custom = encodeMemoryAlphabetPersonal('a', {
      name: 'Aunt Amal',
      emoji: '🦋',
      why: 'Amal starts with A',
    })!;
    render(<PegSpeller choices={{ a: custom }} onSelect={onSelect} />);
    fireEvent.change(screen.getByLabelText('Spell it out'), { target: { value: 'A0' } });
    expect(
      screen.getByRole('img', { name: 'A is Aunt Amal' }).querySelector('.peg-plate__emoji')
        ?.textContent,
    ).toBe('🦋');
    fireEvent.click(screen.getByRole('button', { name: '0 has no picture yet — choose one' }));
    expect(onSelect).toHaveBeenCalledWith('n0', ['n0']);
  });

  it('localizes its input and gap guidance in Spanish', () => {
    render(
      <MemoryAlphabetLocaleProvider language="es">
        <PegSpeller choices={{}} onSelect={vi.fn()} />
      </MemoryAlphabetLocaleProvider>,
    );
    fireEvent.change(screen.getByLabelText('Escríbelo'), { target: { value: 'a' } });
    expect(screen.getByText('Falta 1 imagen; pulsa ? para completarla.')).toBeTruthy();
  });
});
