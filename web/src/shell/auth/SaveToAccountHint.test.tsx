/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';

const access = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({ usePersonalizationAccess: () => access }));

describe('SaveToAccountHint', () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.assign(access, {
      canMark: false,
      canSave: true,
      savesToAccount: false,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockClear();
  });

  it('tells a Free account its work is in this browser and offers Pro', () => {
    render(<SaveToAccountHint source="test" what="notes" />);
    expect(screen.getByRole('note').textContent).toContain('Saved in this browser');
    fireEvent.click(screen.getByRole('button', { name: 'Get Pro to save notes to your account' }));
    expect(access.requireAccount).toHaveBeenCalledOnce();
  });

  it('asks a guest to sign in first', () => {
    access.needsSignIn = true;
    render(<SaveToAccountHint source="test" what="notes" />);
    expect(
      screen.getByRole('button', { name: 'Sign in and get Pro to save notes to your account' }),
    ).toBeTruthy();
  });

  it('respects a Pro learner who keeps learning on this device', () => {
    access.canMark = true;
    render(<SaveToAccountHint source="test" />);
    expect(screen.getByRole('note').textContent).toContain('Kept on this device');
    expect(screen.getByRole('link', { name: 'Change' }).getAttribute('href')).toBe('/profile#data');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says nothing once work reaches the account, or while the plan is unknown', () => {
    access.canMark = true;
    access.savesToAccount = true;
    const { container, rerender } = render(<SaveToAccountHint source="test" />);
    expect(container.textContent).toBe('');
    access.savesToAccount = false;
    access.canMark = false;
    access.planUnresolved = true;
    rerender(<SaveToAccountHint source="test" />);
    expect(container.textContent).toBe('');
  });
});
