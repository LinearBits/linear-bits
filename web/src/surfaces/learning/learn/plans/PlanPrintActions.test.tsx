// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanPrintActions, PlanPrintControls } from './PlanPrintActions';

const premiumState = vi.hoisted(() => ({
  printable: { allowed: true, loading: false, resolved: true, minPlan: 'pro' },
}));
const authState = vi.hoisted(() => ({
  current: {
    profile: { id: 'learner-a' } as { id: string } | null,
    isAnonymous: false,
    loading: false,
  },
}));
const operationMocks = vi.hoisted(() => ({
  authorize: vi.fn(async () => ({
    ok: true as const,
    status: 200,
    data: { authorized: true as const, operation: 'printable-packs' as const },
  })),
  print: vi.fn(),
  cancelPrint: vi.fn(),
}));

vi.mock('@/platform/api/learningApi', async (importOriginal) => ({
  premiumOperationRefusalMessage: (
    await importOriginal<typeof import('@/platform/api/learningApi')>()
  ).premiumOperationRefusalMessage,
  authorizePremiumLearningOperation: operationMocks.authorize,
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState.current }));

vi.mock('./usePlanPrint', () => ({
  usePlanPrint: () => ({
    printing: null,
    reserve: () => ({ print: operationMocks.print, cancel: operationMocks.cancelPrint }),
  }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      getItem: (id: string) => ({ id, title: id, kind: 'problem', tags: [], difficulty: 'Easy' }),
    },
  }),
}));

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    activePlan: { id: 'plan-1', title: 'Blind 75', notes: '' },
    itemIds: ['p1'],
  }),
}));

const unreadable = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) =>
    unreadable.ids.has(id)
      ? { locked: true, reason: 'plan', read: false, practice: false }
      : { locked: false, read: true, practice: true },
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PRINTABLE_PACKS: 'printable_packs',
  usePremiumFeature: () => premiumState.printable,
}));

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title, intent }: { title: string; intent?: unknown }) => (
    <div role="note" data-intent={JSON.stringify(intent ?? null)}>
      {title}
    </div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  unreadable.ids = new Set();
  premiumState.printable = { allowed: true, loading: false, resolved: true, minPlan: 'pro' };
  authState.current = { profile: { id: 'learner-a' }, isAnonymous: false, loading: false };
});

afterEach(() => {
  cleanup();
});

describe('PlanPrintActions', () => {
  it('renders the three print actions for Pro', () => {
    render(<PlanPrintActions />);

    expect(screen.getByRole('button', { name: /Print study plan/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Print practice problems/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Print solution cheat sheet/ })).toBeTruthy();
  });

  it('renders medium labels without the long hints', () => {
    render(<PlanPrintActions medium />);

    expect(screen.getByRole('button', { name: 'Print study plan' }).textContent).toContain(
      'Study plan',
    );
    expect(screen.getByText('Problems')).toBeTruthy();
    expect(screen.getByText('Cheat sheet')).toBeTruthy();
    expect(screen.queryByText('Sessions + checkboxes')).toBeNull();
    expect(screen.getByRole('button', { name: 'Print study plan' }).getAttribute('title')).toBe(
      'Sessions + checkboxes',
    );
  });

  it('renders icon-only print actions in inline mode', () => {
    render(<PlanPrintActions inline />);

    expect(screen.getByRole('button', { name: /Print study plan/ })).toBeTruthy();
    expect(screen.queryByText('Study plan')).toBeNull();
    expect(screen.queryByText('Sessions + checkboxes')).toBeNull();
  });

  it('requires server authorization before printing', async () => {
    render(<PlanPrintActions />);
    fireEvent.click(screen.getByRole('button', { name: /Print study plan/ }));

    await waitFor(() =>
      expect(operationMocks.authorize).toHaveBeenCalledWith('printable-packs', expect.any(String)),
    );
    expect(operationMocks.print).toHaveBeenCalledWith(
      'plan',
      expect.objectContaining({ title: 'Blind 75' }),
    );
  });

  it('withholds the steps this viewer cannot read from the printed pack', async () => {
    unreadable.ids = new Set(['locked-step']);
    render(
      <PlanPrintControls
        plan={{ id: 'selected', title: 'Selected practice', notes: '' }}
        itemIds={['open-step', 'locked-step']}
        compact
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print solution cheat sheet' }));
    await waitFor(() => expect(operationMocks.print).toHaveBeenCalledOnce());
    const source = operationMocks.print.mock.calls[0]?.[1] as {
      items: { id: string }[];
      withheldIds: ReadonlySet<string>;
    };
    expect(source.items.map((item) => item.id)).toEqual(['open-step', 'locked-step']);
    expect([...source.withheldIds]).toEqual(['locked-step']);
  });

  it('lets an anonymous visitor print while the Free plan includes printable packs', () => {
    // usePremiumFeature opens a Free-plan feature to guests with no catalog wait.
    authState.current = { profile: null, isAnonymous: true, loading: false };
    render(<PlanPrintActions />);

    expect(screen.getByRole('button', { name: /Print study plan/ })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('asks a guest through the upsell once printable packs leave the Free plan', () => {
    authState.current = { profile: null, isAnonymous: true, loading: false };
    premiumState.printable = { allowed: false, loading: false, resolved: true, minPlan: 'pro' };
    render(<PlanPrintActions />);

    expect(screen.queryByRole('button', { name: /Print study plan/ })).toBeNull();
    expect(screen.getByRole('note').textContent).toBe('Printable study packs come with Pro');
  });

  it('keeps the plan pitch for a signed-in account whose plan lacks printable packs', () => {
    premiumState.printable = { allowed: false, loading: false, resolved: true, minPlan: 'pro' };
    render(<PlanPrintActions />);

    const upsell = screen.getByRole('note');
    expect(upsell.textContent).not.toMatch(/Pro feature/);
    expect(upsell.getAttribute('data-intent')).toBe(
      JSON.stringify({ kind: 'printable-pack', planId: 'plan-1', pack: 'plan' }),
    );
    expect(screen.queryByRole('button', { name: /Print study plan/ })).toBeNull();
  });

  it('prints the plan selected for the tools without using the active practice plan', async () => {
    render(
      <PlanPrintControls
        plan={{ id: 'selected', title: 'Selected practice', notes: '' }}
        itemIds={['selected-problem']}
        compact
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print practice problems' }));
    await waitFor(() =>
      expect(operationMocks.print).toHaveBeenCalledWith(
        'problems',
        expect.objectContaining({
          title: 'Selected practice',
          items: [expect.objectContaining({ id: 'selected-problem' })],
        }),
      ),
    );
  });

  it('keeps a pending print alive across an equal re-render of the same plan', async () => {
    // Staleness is keyed on what would print (id, title, notes, the item list),
    // not on object identity: a save re-exposes the same plan mid-authorization,
    // and the Practice-tools host derives a fresh, equal item array from it.
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanPrintControls plan={{ id: 'first', title: 'First', notes: '' }} itemIds={['p1']} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print study plan' }));
    rerender(
      <PlanPrintControls plan={{ id: 'first', title: 'First', notes: '' }} itemIds={['p1']} />,
    );
    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );
    expect(operationMocks.print).toHaveBeenCalledWith(
      'plan',
      expect.objectContaining({ title: 'First' }),
    );
  });

  it("cancels a pending print when the same plan's item list changes", async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanPrintControls plan={{ id: 'first', title: 'First', notes: '' }} itemIds={['p1']} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print study plan' }));
    rerender(
      <PlanPrintControls
        plan={{ id: 'first', title: 'First', notes: '' }}
        itemIds={['p1', 'p2']}
      />,
    );
    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );
    expect(operationMocks.print).not.toHaveBeenCalled();
  });

  it('cancels a pending print when the selected plan changes and prevents duplicate requests', async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanPrintControls plan={{ id: 'first', title: 'First', notes: '' }} itemIds={['p1']} />,
    );
    const button = screen.getByRole('button', { name: 'Print study plan' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(operationMocks.authorize).toHaveBeenCalledTimes(1);
    rerender(
      <PlanPrintControls plan={{ id: 'second', title: 'Second', notes: '' }} itemIds={['p2']} />,
    );
    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );
    expect(operationMocks.print).not.toHaveBeenCalled();
    // The popup was opened inside the click; a print that will not happen
    // closes it rather than leaving a "Preparing…" window behind.
    expect(operationMocks.cancelPrint).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Print study plan' }));
    await waitFor(() =>
      expect(operationMocks.print).toHaveBeenCalledWith(
        'plan',
        expect.objectContaining({ title: 'Second' }),
      ),
    );
  });

  it('cancels a pending print after the signed-in account changes', async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanPrintControls plan={{ id: 'plan-1', title: 'Blind 75', notes: '' }} itemIds={['p1']} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Print study plan/ }));
    authState.current = { profile: { id: 'learner-b' }, isAnonymous: false, loading: false };
    rerender(
      <PlanPrintControls plan={{ id: 'plan-1', title: 'Blind 75', notes: '' }} itemIds={['p1']} />,
    );

    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );

    expect(operationMocks.print).not.toHaveBeenCalled();
    expect(operationMocks.cancelPrint).toHaveBeenCalledTimes(1);
  });
});
