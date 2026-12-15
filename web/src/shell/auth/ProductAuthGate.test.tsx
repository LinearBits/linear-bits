/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProductAuthGate } from './ProductAuthGate';

const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('./AuthPopover', () => ({ AuthPopover: () => null }));

const props = {
  variant: 'test',
  icon: <span aria-hidden>Icon</span>,
  eyebrow: 'Account',
  title: 'Sign in to continue',
  lede: 'Your progress will stay in sync.',
};

describe('ProductAuthGate conversion', () => {
  it('opens the signup tab — Sign in free is the account, not a returning login', () => {
    render(<ProductAuthGate {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({
      tab: 'signup',
      source: 'product-gate:test',
    });
  });
});

describe('ProductAuthGate heading', () => {
  it('stays subordinate when embedded in a page', () => {
    render(<ProductAuthGate {...props} />);
    expect(screen.getByRole('heading', { level: 2, name: props.title })).toBeTruthy();
  });

  it('can own the heading on a full-page route gate', () => {
    render(<ProductAuthGate {...props} headingLevel="h1" />);
    expect(screen.getByRole('heading', { level: 1, name: props.title })).toBeTruthy();
  });
});

describe('ProductAuthGate preview', () => {
  it('hides a decorative preview from assistive tech', () => {
    render(<ProductAuthGate {...props} preview={<span>Fabricated dashboard</span>} />);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('names a preview that carries the real locked content', () => {
    render(
      <ProductAuthGate
        {...props}
        preview={<span>Scene</span>}
        previewLabel="A look inside “Two sum”"
      />,
    );
    expect(screen.getByRole('complementary', { name: 'A look inside “Two sum”' })).toBeTruthy();
  });
});

it('links each access prompt to its own title and explanation', () => {
  render(
    <>
      <ProductAuthGate {...props} title="Sales" lede="Manage orders" />
      <ProductAuthGate {...props} title="Inventory" lede="Check stock" />
    </>,
  );
  expect(screen.getByRole('region', { name: 'Sales', description: 'Manage orders' })).toBeTruthy();
  expect(
    screen.getByRole('region', { name: 'Inventory', description: 'Check stock' }),
  ).toBeTruthy();
});
