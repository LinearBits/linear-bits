// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';

const access = vi.hoisted(() => ({ value: { state: 'open' } as CatalogItemAccessState }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useCatalogItemAccess: () => access.value };
});

vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', async () => {
  const { usePracticeAccess } = await import('@/surfaces/learning/learn/premium/CatalogItemGate');
  return {
    PracticeLockedNotice: ({ drill }: { drill?: string }) => {
      const seen = usePracticeAccess();
      return (
        <div
          data-testid="practice-locked-notice"
          data-drill={drill}
          data-access={seen.state === 'locked' ? `locked:${seen.reason}` : seen.state}
        />
      );
    },
  };
});

vi.mock('./ProblemOverviewBody', () => ({
  ProblemOverviewBody: () => <div data-testid="overview-body" />,
}));

import { OverviewCanvasBody } from './studioCanvasBodies';

const item = { id: 'two-sum', title: 'Two Sum', tags: [], kind: 'problem' } as unknown as Item;

function mount(node: ReactNode) {
  return render(
    <CanvasStaticProvider value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}>
      {node}
    </CanvasStaticProvider>,
  );
}

describe('studio canvas bodies practice gate', () => {
  beforeEach(() => {
    access.value = { state: 'open' };
  });
  afterEach(cleanup);

  it('withholds the overview for a locked problem', () => {
    access.value = { state: 'locked', reason: 'plan' };
    mount(<OverviewCanvasBody />);
    expect(screen.queryByTestId('overview-body')).toBeNull();
    expect(screen.getByTestId('overview-canvas-locked')).toBeTruthy();
    expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
  });
});
