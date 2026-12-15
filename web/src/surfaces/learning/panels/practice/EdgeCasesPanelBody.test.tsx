/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EdgeCasesPanelBody } from './EdgeCasesPanelBody';

const mocks = vi.hoisted(() => ({
  done: { 'Single element': true } as Record<string, boolean>,
  toggle: vi.fn(),
  access: {
    canMark: true,
    canSave: true,
    savesToAccount: true,
    needsSignIn: false,
    pending: false,
    planUnresolved: false,
    requireAccount: vi.fn(() => true),
  },
}));

function setAccess(next: Partial<Omit<typeof mocks.access, 'requireAccount'>>) {
  Object.assign(mocks.access, next);
}
const FREE = { canMark: false, canSave: true, savesToAccount: false };

vi.mock('@/store/practice/edgeCases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/practice/edgeCases')>()),
  useEdgeCases: () => [mocks.done, mocks.toggle],
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mocks.access,
}));
vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({ item: { id: 'two-sum' } }),
  Hint: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  Pill: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Meter: () => null,
  CheckRow: ({
    checked,
    onChange,
    children,
  }: {
    checked: boolean;
    onChange: () => void;
    children: ReactNode;
  }) => (
    <label>
      <input type="checkbox" checked={checked} onChange={onChange} />
      {children}
    </label>
  ),
}));

describe('EdgeCasesPanelBody', () => {
  beforeEach(() => {
    mocks.toggle.mockClear();
    mocks.access.requireAccount.mockReset().mockReturnValue(true);
    setAccess({
      canMark: true,
      canSave: true,
      savesToAccount: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
  });

  it('shows saved ticks to everyone', () => {
    setAccess(FREE);
    render(<EdgeCasesPanelBody />);
    expect(screen.getByLabelText<HTMLInputElement>('Single element').checked).toBe(true);
    expect(screen.getByText('1/8')).toBeTruthy();
    expect(mocks.access.requireAccount).not.toHaveBeenCalled();
  });

  it('saves a tick for a Pro member without a hint', () => {
    render(<EdgeCasesPanelBody />);
    fireEvent.click(screen.getByLabelText('Empty input (length 0)'));
    expect(mocks.toggle).toHaveBeenCalledWith('Empty input (length 0)');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it.each([
    ['Free member', { ...FREE, needsSignIn: false }, 'Keep it with Pro'],
    ['guest', { ...FREE, needsSignIn: true }, 'Sign in & go Pro to keep it'],
  ])('keeps a %s tick in this browser and offers the account quietly', (_who, access, cta) => {
    setAccess(access);
    render(<EdgeCasesPanelBody />);
    fireEvent.click(screen.getByLabelText('Empty input (length 0)'));
    expect(mocks.toggle).toHaveBeenCalledWith('Empty input (length 0)');
    expect(mocks.access.requireAccount).not.toHaveBeenCalled();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    expect(screen.getByText(cta)).toBeTruthy();
  });

  it('writes nothing and shows no upsell while identity is unsettled or read-only', () => {
    setAccess({ ...FREE, canSave: false, pending: true, planUnresolved: true });
    render(<EdgeCasesPanelBody />);
    fireEvent.click(screen.getByLabelText('Empty input (length 0)'));
    expect(mocks.toggle).not.toHaveBeenCalled();
    expect(mocks.access.requireAccount).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>('Empty input (length 0)').checked).toBe(false);
    expect(screen.queryByRole('note')).toBeNull();
  });
});
