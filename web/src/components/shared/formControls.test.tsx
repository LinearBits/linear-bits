/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field, TextInput } from '@linearbits/shared/ui/formControls';

describe('formControls - Field and TextInput', () => {
  it('renders label and hint when valid', () => {
    render(
      <Field label="Username" hint="Enter your handle">
        <TextInput placeholder="Handle" />
      </Field>,
    );
    expect(screen.getByText('Username')).not.toBeNull();
    expect(screen.getByText('Enter your handle')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders error message with role="alert" when error is provided', () => {
    render(
      <Field label="Email" hint="Your work email" error="Email is invalid">
        <TextInput aria-invalid={true} placeholder="work@example.com" />
      </Field>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toBe('Email is invalid');
    // Hint should be suppressed when error is active
    expect(screen.queryByText('Your work email')).toBeNull();

    const input = screen.getByPlaceholderText('work@example.com');
    expect(input.getAttribute('data-invalid')).toBe('true');
  });
});
