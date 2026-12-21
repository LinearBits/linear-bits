// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  InputOTP,
  OTP_PATTERN_DIGITS_AND_CHARS,
  sanitizeOtp,
  type InputOTPHandle,
} from './InputOTP';

afterEach(() => {
  cleanup();
});

function slots(): HTMLInputElement[] {
  return screen.getAllByRole('textbox') as HTMLInputElement[];
}

function codeOf(): string {
  return slots()
    .map((s) => s.value)
    .join('');
}

describe('sanitizeOtp', () => {
  it('keeps matching characters up to max, even with global regexes', () => {
    expect(sanitizeOtp('12-34 56x7', /^\d$/, 6)).toBe('123456');
    expect(sanitizeOtp('a1b2', /\d/g, 6)).toBe('12');
  });
});

describe('InputOTP', () => {
  it('renders labelled slots with OTP autofill hints on the first slot', () => {
    render(<InputOTP aria-label="Verification code" id="otp" />);
    expect(screen.getByRole('group', { name: 'Verification code' })).toBeTruthy();
    const all = slots();
    expect(all).toHaveLength(6);
    expect(all[0]?.getAttribute('aria-label')).toBe('Digit 1 of 6');
    expect(all[5]?.getAttribute('aria-label')).toBe('Digit 6 of 6');
    expect(all[0]?.getAttribute('autocomplete')).toBe('one-time-code');
    expect(all[0]?.id).toBe('otp');
    expect(all[1]?.getAttribute('autocomplete')).toBe('off');
    expect(all.every((s) => s.getAttribute('inputmode') === 'numeric')).toBe(true);
  });

  it('advances on typing, rejects non-matching characters, and fires onComplete', () => {
    const onChange = vi.fn();
    const onComplete = vi.fn();
    render(<InputOTP length={4} onChange={onChange} onComplete={onComplete} />);
    fireEvent.change(slots()[0]!, { target: { value: 'x' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(slots()[0]!, { target: { value: '1' } });
    expect(document.activeElement).toBe(slots()[1]);
    fireEvent.change(slots()[1]!, { target: { value: '2' } });
    fireEvent.change(slots()[2]!, { target: { value: '3' } });
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.change(slots()[3]!, { target: { value: '4' } });
    expect(onChange).toHaveBeenLastCalledWith('1234');
    expect(onComplete).toHaveBeenCalledWith('1234');
    expect(codeOf()).toBe('1234');
    expect(screen.getByRole('group').getAttribute('data-complete')).toBe('true');
  });

  it('distributes a paste from the focused slot and filters separators', () => {
    const onComplete = vi.fn();
    render(<InputOTP onComplete={onComplete} />);
    fireEvent.paste(slots()[0]!, { clipboardData: { getData: () => '123-456' } });
    expect(codeOf()).toBe('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
    expect(document.activeElement).toBe(slots()[5]);
  });

  it('spreads a whole-code autofill into the first slot', () => {
    render(<InputOTP length={4} />);
    fireEvent.change(slots()[0]!, { target: { value: '9876' } });
    expect(codeOf()).toBe('9876');
  });

  it('Backspace clears the slot, then moves back and clears the previous one', () => {
    render(<InputOTP length={4} defaultValue="123" />);
    const all = slots();
    act(() => all[2]!.focus());
    fireEvent.keyDown(all[2]!, { key: 'Backspace' });
    expect(codeOf()).toBe('12');
    expect(document.activeElement).toBe(slots()[2]);
    fireEvent.keyDown(slots()[2]!, { key: 'Backspace' });
    expect(codeOf()).toBe('1');
    expect(document.activeElement).toBe(slots()[1]);
  });

  it('moves with Arrow, Home and End keys and never past the first empty slot', () => {
    render(<InputOTP length={5} defaultValue="12" />);
    const all = slots();
    act(() => all[0]!.focus());
    fireEvent.keyDown(all[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(all[1]);
    fireEvent.keyDown(all[1]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(all[2]);
    fireEvent.keyDown(all[2]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(all[2]);
    fireEvent.keyDown(all[2]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(all[1]);
    fireEvent.keyDown(all[1]!, { key: 'Home' });
    expect(document.activeElement).toBe(all[0]);
    fireEvent.keyDown(all[0]!, { key: 'End' });
    expect(document.activeElement).toBe(all[2]);
    // Clicking a later empty slot lands on the first empty one.
    act(() => all[4]!.focus());
    expect(document.activeElement).toBe(all[2]);
  });

  it('works controlled and replaces a filled slot when typed over', () => {
    function Controlled() {
      const [code, setCode] = useState('1234');
      return (
        <>
          <InputOTP length={4} value={code} onChange={setCode} />
          <output>{code}</output>
        </>
      );
    }
    render(<Controlled />);
    fireEvent.change(slots()[1]!, { target: { value: '29' } });
    expect(screen.getByRole('status').textContent).toBe('1934');
  });

  it('renders a separator, supports custom patterns, name, disabled and invalid', () => {
    const ref = createRef<InputOTPHandle>();
    const { container } = render(
      <form>
        <InputOTP
          ref={ref}
          length={6}
          separatorAfter={3}
          pattern={OTP_PATTERN_DIGITS_AND_CHARS}
          inputMode="text"
          name="code"
          defaultValue="ab12cd"
          invalid
          disabled
        />
      </form>,
    );
    expect(container.querySelectorAll('[data-slot="input-otp-separator"]')).toHaveLength(1);
    const all = slots();
    expect(all.every((s) => s.disabled)).toBe(true);
    expect(all.every((s) => s.getAttribute('aria-invalid') === 'true')).toBe(true);
    expect(all[0]?.getAttribute('inputmode')).toBe('text');
    expect(container.querySelector<HTMLInputElement>('input[name="code"]')?.value).toBe('ab12cd');
    expect(ref.current).toBeTruthy();
  });

  it('imperative clear resets the code and focuses the first slot', () => {
    const ref = createRef<InputOTPHandle>();
    const onChange = vi.fn();
    render(<InputOTP ref={ref} length={3} defaultValue="123" onChange={onChange} />);
    act(() => ref.current!.clear());
    expect(codeOf()).toBe('');
    expect(onChange).toHaveBeenCalledWith('');
    expect(document.activeElement).toBe(slots()[0]);
  });
});
