// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExpandingTextArea, resizeTextArea } from './ExpandingTextArea';

afterEach(() => {
  cleanup();
});

const METRICS = {
  lineHeight: '20px',
  fontSize: '14px',
  paddingTop: '4px',
  paddingBottom: '4px',
  borderTopWidth: '1px',
  borderBottomWidth: '1px',
};

/** happy-dom has no layout: fake a scrollHeight of `lines` × 20px + padding. */
function fakeContent(el: HTMLTextAreaElement, lines: () => number) {
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    get: () => lines() * 20 + 8,
  });
}

describe('resizeTextArea', () => {
  it('clamps height between minRows and maxRows and toggles scrolling', () => {
    const el = document.createElement('textarea');
    Object.assign(el.style, METRICS);
    document.body.append(el);
    let lines = 1;
    fakeContent(el, () => lines);

    resizeTextArea(el, 2, 4);
    expect(el.style.height).toBe('50px'); // 2 rows + 8 padding + 2 border
    expect(el.style.overflowY).toBe('hidden');

    lines = 3;
    resizeTextArea(el, 2, 4);
    expect(el.style.height).toBe('70px');

    lines = 10;
    resizeTextArea(el, 2, 4);
    expect(el.style.height).toBe('90px');
    expect(el.style.overflowY).toBe('auto');

    resizeTextArea(el, 1);
    expect(el.style.height).toBe('210px');
    el.remove();
  });
});

function Controlled({ onSubmit }: { readonly onSubmit: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <ExpandingTextArea
      aria-label="Message"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onSubmit={onSubmit}
      minRows={1}
      maxRows={3}
      style={METRICS}
    />
  );
}

describe('ExpandingTextArea', () => {
  it('forwards its ref and applies input styling with rows=minRows', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<ExpandingTextArea ref={ref} aria-label="Notes" minRows={2} aria-invalid="true" />);
    const el = screen.getByRole('textbox', { name: 'Notes' });
    expect(ref.current).toBe(el);
    expect(el.getAttribute('rows')).toBe('2');
    expect(el.className).toContain('shared-input');
    expect(el.className).toContain('resize-none');
    expect(el.getAttribute('data-invalid')).toBe('true');
  });

  it('grows when the value changes', () => {
    let lines = 1;
    const original = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'scrollHeight');
    Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => lines * 20 + 8,
    });
    try {
      const { rerender } = render(
        <ExpandingTextArea aria-label="Grow" value="a" maxRows={3} style={METRICS} readOnly />,
      );
      const el = screen.getByRole('textbox', { name: 'Grow' }) as HTMLTextAreaElement;
      expect(el.style.height).toBe('30px');
      lines = 2;
      rerender(
        <ExpandingTextArea aria-label="Grow" value={'a\nb'} maxRows={3} style={METRICS} readOnly />,
      );
      expect(el.style.height).toBe('50px');
    } finally {
      if (original) Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', original);
      else delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
  });

  it('re-measures on input when uncontrolled and calls the user onInput', () => {
    const onInput = vi.fn();
    render(<ExpandingTextArea aria-label="Free" style={METRICS} onInput={onInput} />);
    const el = screen.getByRole('textbox', { name: 'Free' }) as HTMLTextAreaElement;
    let lines = 1;
    fakeContent(el, () => lines);
    lines = 4;
    fireEvent.input(el, { target: { value: '1\n2\n3\n4' } });
    expect(onInput).toHaveBeenCalledOnce();
    expect(el.style.height).toBe('90px');
  });

  it('submits on Enter, inserts newline on Shift+Enter, and ignores IME commits', () => {
    const onSubmit = vi.fn();
    render(<Controlled onSubmit={onSubmit} />);
    const el = screen.getByRole('textbox', { name: 'Message' });
    fireEvent.change(el, { target: { value: 'hello' } });

    const shift = fireEvent.keyDown(el, { key: 'Enter', shiftKey: true });
    expect(shift).toBe(true); // default not prevented → newline
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(el, { key: 'Enter', keyCode: 229 });
    fireEvent.keyDown(el, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();

    const enter = fireEvent.keyDown(el, { key: 'Enter' });
    expect(enter).toBe(false);
    expect(onSubmit).toHaveBeenCalledWith('hello', expect.anything());
  });

  it('leaves Enter alone without onSubmit or when onKeyDown prevents it', () => {
    const onKeyDown = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const onSubmit = vi.fn();
    const { rerender } = render(<ExpandingTextArea aria-label="Plain" />);
    const el = screen.getByRole('textbox', { name: 'Plain' });
    expect(fireEvent.keyDown(el, { key: 'Enter' })).toBe(true);
    rerender(<ExpandingTextArea aria-label="Plain" onKeyDown={onKeyDown} onSubmit={onSubmit} />);
    fireEvent.keyDown(el, { key: 'Enter' });
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
