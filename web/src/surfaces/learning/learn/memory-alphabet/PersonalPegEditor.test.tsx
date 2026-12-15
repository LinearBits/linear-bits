/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  decodeMemoryAlphabetPersonal,
  encodeMemoryAlphabetPersonal,
} from '@/lib/memory/memoryAlphabetPersonal';
import { PersonalPegEditor } from './PersonalPegEditor';
import { pegById, pegOption } from './pegs';

const peg = pegById('a')!;

describe('PersonalPegEditor', () => {
  it('lets anyone name a familiar picture and choose an emoji', () => {
    const onChoose = vi.fn();
    render(<PersonalPegEditor peg={peg} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Make your own picture' }));
    fireEvent.change(screen.getByLabelText('Picture name'), { target: { value: 'Aunt Amal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Emoji 🦋' }));
    fireEvent.change(screen.getByLabelText(/Why it fits/), {
      target: { value: 'Amal starts with A' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use my picture' }));
    expect(onChoose).toHaveBeenCalledOnce();
    expect(onChoose.mock.calls[0]![0]).toBe('a');
    expect(decodeMemoryAlphabetPersonal(onChoose.mock.calls[0]![1])).toEqual({
      pegId: 'a',
      name: 'Aunt Amal',
      emoji: '🦋',
      why: 'Amal starts with A',
    });
  });

  it('restores and edits a personal picture after reload', () => {
    const custom = encodeMemoryAlphabetPersonal('a', {
      name: 'Aunt Amal',
      emoji: '🦋',
      why: 'Amal starts with A',
    })!;
    const onChoose = vi.fn();
    render(<PersonalPegEditor peg={peg} chosen={pegOption(peg, custom)} onChoose={onChoose} />);
    expect((screen.getByLabelText('Picture name') as HTMLInputElement).value).toBe('Aunt Amal');
    fireEvent.change(screen.getByLabelText('Picture name'), { target: { value: 'Amal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use my picture' }));
    expect(decodeMemoryAlphabetPersonal(onChoose.mock.calls[0]![1])?.name).toBe('Amal');
  });

  it('rejects invalid emoji without saving a broken picture', () => {
    const onChoose = vi.fn();
    render(<PersonalPegEditor peg={peg} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Make your own picture' }));
    fireEvent.change(screen.getByLabelText('Picture name'), { target: { value: 'Amal' } });
    fireEvent.change(screen.getByLabelText('Emoji', { selector: 'input' }), {
      target: { value: 'not an emoji' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use my picture' }));
    expect(onChoose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('choose an emoji');
  });

  it('suggests an editable scene connecting the chosen picture and memory to a place and time', () => {
    const onSaveHook = vi.fn();
    render(
      <PersonalPegEditor
        peg={peg}
        chosen={peg.options[0]}
        onChoose={vi.fn()}
        onSaveHook={onSaveHook}
      />,
    );
    fireEvent.change(screen.getByLabelText('What I want to remember'), {
      target: { value: 'Bring my notebook' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suggest a scene' }));
    const suggestedScene = (screen.getByLabelText('My vivid connection') as HTMLTextAreaElement)
      .value;
    expect(suggestedScene).toContain('Anchor');
    expect(suggestedScene).toContain('Bring my notebook');
    expect(suggestedScene).toContain('Tomorrow at 8 a.m.');
    expect(suggestedScene).toContain('beside your bedroom door');
    expect(suggestedScene).toContain('Tie a card');
    fireEvent.change(screen.getByLabelText('My vivid connection'), {
      target: { value: 'My anchor writes in a giant notebook.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Keep this connection' }));
    expect(onSaveHook).toHaveBeenCalledWith('a', {
      text: 'Bring my notebook',
      scene: 'My anchor writes in a giant notebook.',
    });
  });

  it('clears a connection and lets the learner undo', () => {
    const onSaveHook = vi.fn();
    const onClearHook = vi.fn();
    const hook = { text: 'Notebook', scene: 'An anchor writes with a pen.' };
    render(
      <PersonalPegEditor
        peg={peg}
        chosen={peg.options[0]}
        onChoose={vi.fn()}
        hook={hook}
        onSaveHook={onSaveHook}
        onClearHook={onClearHook}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear connection' }));
    expect(onClearHook).toHaveBeenCalledWith('a');
    fireEvent.click(screen.getByRole('button', { name: 'Undo clear' }));
    expect(onSaveHook).toHaveBeenCalledWith('a', hook);
  });

  it('discards a stale clear undo when an import or page undo restores a connection', () => {
    const onSaveHook = vi.fn();
    const props = {
      peg,
      chosen: peg.options[0],
      onChoose: vi.fn(),
      onSaveHook,
      onClearHook: vi.fn(),
    };
    const original = { text: 'Notebook', scene: 'An anchor writes with a pen.' };
    const restored = { text: 'Keys', scene: 'An anchor unlocks a giant door.' };
    const { rerender } = render(<PersonalPegEditor {...props} hook={original} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear connection' }));
    rerender(<PersonalPegEditor {...props} hook={undefined} />);
    expect(screen.getByRole('button', { name: 'Undo clear' })).toBeTruthy();
    rerender(<PersonalPegEditor {...props} hook={restored} />);
    expect(screen.queryByRole('button', { name: 'Undo clear' })).toBeNull();
    expect((screen.getByLabelText('My vivid connection') as HTMLTextAreaElement).value).toBe(
      restored.scene,
    );
    expect(onSaveHook).not.toHaveBeenCalled();
  });
});
