/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { ProblemRecallDojoProvider } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';

const mocks = vi.hoisted(() => ({
  access: { state: 'open' } as CatalogItemAccessState,
  promptLockedAccess: vi.fn(),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => true }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useCatalogItemAccess: () => mocks.access };
});
// The real prompt hook mounts the auth popover, which needs an AuthProvider;
// this suite only owes it the call contract.
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({
    promptLockedAccess: mocks.promptLockedAccess,
    planLabel: 'Pro',
    minPlan: 'pro',
    sessionExpired: false,
    offer: {
      outcome: 'plan',
      ask: 'plan',
      signedIn: true,
      unlimited: false,
      cost: null,
      balance: 0,
      periodEnd: null,
      target: null,
      walletKnown: true,
    },
  }),
}));
vi.mock('@/hooks/useDojoProgressSync', () => ({ useDojoProgressSync: () => {} }));
vi.mock('@/store/dojo/dojoDialogStore', () => {
  const dialog = { open: false, mode: 'hub' };
  return {
    useDojoDialog: () => dialog,
    useDojoDialogSelector: <T,>(select: (state: typeof dialog) => T) => select(dialog),
  };
});

const item = {
  id: 'prep-arrays-two-sum',
  pluginId: 'prep-arrays-two-sum',
  title: 'Two Sum',
  tags: [],
  kind: 'problem',
} as unknown as Item;

function staticValue() {
  return {
    plugin: { meta: { id: 'prep-arrays-two-sum' }, inputs: [] },
    item,
    inputId: 'default',
    setInputId: () => undefined,
    customInput: null,
    setCustomInput: () => undefined,
    inputFrameCounts: {},
    selectedNode: null,
    setSelectedNode: () => undefined,
  };
}

function renderAdapter() {
  return render(
    <CanvasStaticProvider value={staticValue() as never}>
      <ProblemRecallDojoProvider>
        <p>Run stage</p>
      </ProblemRecallDojoProvider>
    </CanvasStaticProvider>,
  );
}

describe('ProblemRecallDojoProvider', () => {
  beforeEach(() => {
    mocks.access = { state: 'open' };
    mocks.promptLockedAccess.mockClear();
  });
  afterEach(cleanup);

  it.each<[string, CatalogItemAccessState]>([
    ['while access resolves', { state: 'resolving' }],
    ['for a guest on a locked problem', { state: 'locked', reason: 'sign-in' }],
    ['on a practice-locked problem', { state: 'locked', reason: 'plan', read: true }],
  ])('mounts without raising an access dialog %s', (_label, access) => {
    mocks.access = access;
    const { getByText } = renderAdapter();

    // Mounting is not a purchase: only a click opens the access (or spend) flow.
    expect(getByText('Run stage')).toBeTruthy();
    expect(mocks.promptLockedAccess).not.toHaveBeenCalled();
  });
});
