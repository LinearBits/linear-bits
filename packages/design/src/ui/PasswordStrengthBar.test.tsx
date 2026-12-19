// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PasswordStrengthBar, scorePasswordStrength } from './PasswordStrengthBar';

afterEach(() => {
  cleanup();
});

describe('scorePasswordStrength', () => {
  it('scores empty and very short passwords as 0', () => {
    expect(scorePasswordStrength('')).toEqual({
      score: 0,
      label: 'Very weak',
      suggestions: ['Enter a password.'],
    });
    expect(scorePasswordStrength('abc').score).toBe(0);
  });

  it('treats common passwords, suffix variants, and leetspeak as 0', () => {
    for (const pw of ['password', 'Password123!', 'P@ssw0rd', 'qwerty']) {
      const result = scorePasswordStrength(pw);
      expect(result.score).toBe(0);
      expect(result.suggestions[0]).toBe('This is a commonly used password.');
    }
  });

  it('caps single-class passwords and penalises runs', () => {
    expect(scorePasswordStrength('correcthorse').score).toBe(1);
    const repeated = scorePasswordStrength('aaaaaaaaaaaaaaaa');
    expect(repeated.score).toBe(1);
    expect(repeated.suggestions.some((s) => s.includes('repeated'))).toBe(true);
    const sequential = scorePasswordStrength('Abcdefgh1!');
    expect(sequential.score).toBe(1);
    expect(sequential.suggestions.some((s) => s.includes('sequences'))).toBe(true);
  });

  it('rewards length and character variety', () => {
    const fair = scorePasswordStrength('Fairpass99x');
    expect(fair).toEqual({
      score: 2,
      label: 'Fair',
      suggestions: ['Use at least 12 characters.', 'Add a symbol.'],
    });
    expect(scorePasswordStrength('Tr0ub4dor&3x')).toEqual({
      score: 4,
      label: 'Very strong',
      suggestions: [],
    });
    expect(scorePasswordStrength('Summer-Garden-42').score).toBe(4);
  });
});

describe('PasswordStrengthBar', () => {
  it('renders nothing for an empty password unless showEmpty', () => {
    const { container, rerender } = render(<PasswordStrengthBar password="" />);
    expect(container.innerHTML).toBe('');
    rerender(<PasswordStrengthBar password="" showEmpty />);
    const meter = screen.getByRole('meter', { name: 'Password strength' });
    expect(meter.getAttribute('aria-valuetext')).toBe('No password');
    expect(container.querySelectorAll('[data-filled="true"]')).toHaveLength(0);
  });

  it('exposes score through the meter and a polite live description', () => {
    const { container } = render(<PasswordStrengthBar password="Fairpass99x" id="pw-help" />);
    const meter = screen.getByRole('meter', { name: 'Password strength' });
    expect(meter.getAttribute('aria-valuenow')).toBe('2');
    expect(meter.getAttribute('aria-valuetext')).toBe('Fair');
    const live = document.getElementById('pw-help')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.textContent).toContain('Fair');
    expect(live.textContent).toContain('Use at least 12 characters.');
    expect(live.textContent).not.toContain('Add a symbol.');
    const filled = container.querySelectorAll('[data-filled="true"]');
    expect(filled).toHaveLength(2);
    expect(filled[0]?.className).toContain('bg-warn');
  });

  it('lights one bad segment for a weak but non-empty password and uses good tone when strong', () => {
    const { container, rerender } = render(<PasswordStrengthBar password="password" />);
    let filled = container.querySelectorAll('[data-filled="true"]');
    expect(filled).toHaveLength(1);
    expect(filled[0]?.className).toContain('bg-bad');
    rerender(<PasswordStrengthBar password="Tr0ub4dor&3x" maxSuggestions={3} />);
    filled = container.querySelectorAll('[data-filled="true"]');
    expect(filled).toHaveLength(4);
    expect(filled[3]?.className).toContain('bg-good');
  });

  it('prefers a supplied result over the built-in heuristic', () => {
    render(
      <PasswordStrengthBar
        password="anything"
        result={{ score: 3, label: 'Server says strong', suggestions: [] }}
      />,
    );
    expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe('Server says strong');
  });
});
