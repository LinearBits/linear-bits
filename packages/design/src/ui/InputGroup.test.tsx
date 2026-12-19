// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from './InputGroup';

afterEach(() => {
  cleanup();
});

describe('InputGroup', () => {
  it('renders a labelled group with start/end addons and forwards the input ref', () => {
    const ref = createRef<HTMLInputElement>();
    render(
      <InputGroup aria-label="Site URL">
        <InputGroupAddon>
          <InputGroupText>https://</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput ref={ref} aria-label="Domain" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>.com</InputGroupText>
        </InputGroupAddon>
      </InputGroup>,
    );
    const group = screen.getByRole('group', { name: 'Site URL' });
    expect(group.getAttribute('data-slot')).toBe('input-group');
    const input = screen.getByRole('textbox', { name: 'Domain' });
    expect(ref.current).toBe(input);
    expect(input.getAttribute('data-slot')).toBe('input-group-control');
    const addons = group.querySelectorAll('[data-slot="input-group-addon"]');
    expect(addons[0]?.getAttribute('data-align')).toBe('inline-start');
    expect(addons[0]?.className).toContain('order-first');
    expect(addons[1]?.getAttribute('data-align')).toBe('inline-end');
    expect(addons[1]?.className).toContain('order-last');
    // Focus ring and invalid chrome live on the group via :has().
    expect(group.className).toContain('has-[[data-slot=input-group-control]:focus-visible]:ring-2');
    expect(group.className).toContain('has-[[data-slot][aria-invalid=true]]:border-bad');
  });

  it('focuses the input when a non-button addon area is clicked', () => {
    const onAddonClick = vi.fn();
    render(
      <InputGroup>
        <InputGroupAddon onClick={onAddonClick}>
          <InputGroupText>@</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Handle" />
      </InputGroup>,
    );
    fireEvent.click(screen.getByText('@'));
    expect(onAddonClick).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Handle' }));
  });

  it('does not steal focus from addon buttons and fires their click', () => {
    const onClear = vi.fn();
    render(
      <InputGroup>
        <InputGroupInput aria-label="Query" defaultValue="abc" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton aria-label="Clear" icon={<span>×</span>} onClick={onClear} />
        </InputGroupAddon>
      </InputGroup>,
    );
    const clear = screen.getByRole('button', { name: 'Clear' });
    clear.focus();
    fireEvent.click(clear);
    expect(onClear).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(clear);
    expect(clear.getAttribute('type')).toBe('button');
    expect(clear.getAttribute('data-size')).toBe('icon');
  });

  it('respects a preventDefault in the addon onClick', () => {
    render(
      <InputGroup>
        <InputGroupAddon onClick={(e) => e.preventDefault()}>
          <InputGroupText>#</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Tag" />
      </InputGroup>,
    );
    fireEvent.click(screen.getByText('#'));
    expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Tag' }));
  });

  it('passes aria-invalid and disabled through to the input and marks the group', () => {
    render(
      <InputGroup disabled>
        <InputGroupInput aria-label="Email" aria-invalid="true" disabled />
        <InputGroupAddon align="inline-end">
          <InputGroupButton disabled>Send</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>,
    );
    const input = screen.getByRole('textbox', { name: 'Email' }) as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.disabled).toBe(true);
    expect(screen.getByRole('group').getAttribute('data-disabled')).toBe('true');
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
