// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { STORAGE_KEYS } from '@/store/storageKeys';

const access = vi.hoisted(() => ({ value: { state: 'open' } as CatalogItemAccessState }));
const personalization = vi.hoisted(() => ({ canMark: true }));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ canMark: personalization.canMark }),
}));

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

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

const studio = vi.hoisted(() => ({ reference: 'func main() {}', hasReassemble: true }));

vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({ reference: studio.reference }),
  useCodeStudioPhase: () => ({ hasReassemble: studio.hasReassemble }),
}));

vi.mock('@/surfaces/learning/learn/studio/useStudioSpineNav', () => ({
  useStudioSpineNav: () => ({ onNext: undefined, nextLabel: undefined }),
}));

vi.mock('@/surfaces/learning/learn/studio/components/assemble/assembleModeContext', () => ({
  AssembleModeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  AssembleModeTabs: () => <div data-testid="assemble-mode-tabs" />,
}));

vi.mock('@/surfaces/learning/learn/studio/components/RecallPane', () => ({
  RecallPane: () => <div data-testid="recall-pane" />,
}));

vi.mock('@/surfaces/learning/learn/studio/components/TypeAlongPane', () => ({
  TypeAlongPane: () => <div data-testid="typealong-pane" />,
}));

vi.mock('./StudioAssembleStageBody', () => ({
  StudioAssembleStageBody: () => <div data-testid="assemble-stage" />,
}));

vi.mock('@/surfaces/learning/panels/PanelNodeHeader', () => ({
  PanelNodeHeader: ({ inlineToolbar }: { inlineToolbar?: ReactNode }) => (
    <div data-testid="panel-header">{inlineToolbar}</div>
  ),
}));

import { BuildStudioBody } from './BuildStudioBody';

const item = { id: 'two-sum', title: 'Two Sum', tags: [], kind: 'problem' } as unknown as Item;

function renderBuild(initialBuildMode?: 'implement' | 'type' | 'rebuild') {
  return render(
    <CanvasStaticProvider value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}>
      <BuildStudioBody
        headerProps={{ title: 'Build' } as never}
        hideHeader={false}
        headerDensity="compact"
        narrowBody={false}
        {...(initialBuildMode ? { initialBuildMode } : {})}
      />
    </CanvasStaticProvider>,
  );
}

describe('BuildStudioBody practice gate', () => {
  beforeEach(() => {
    access.value = { state: 'open' };
    personalization.canMark = true;
    studio.reference = 'func main() {}';
    studio.hasReassemble = true;
    localStorage.removeItem(STORAGE_KEYS.BUILD_TAB);
    flags.off.clear();
  });
  afterEach(cleanup);

  it('drops the Type-along tab and pane while the typealong flag is off', () => {
    flags.off.add('typealong');
    renderBuild('type');
    expect(screen.queryByRole('tab', { name: /Type-along/ })).toBeNull();
    expect(screen.queryByTestId('typealong-pane')).toBeNull();
    expect(screen.getByRole('tab', { name: /Implement/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('mounts every available pane for an entitled viewer', () => {
    renderBuild();
    expect(screen.getByTestId('recall-pane')).toBeTruthy();
    expect(screen.getByTestId('typealong-pane')).toBeTruthy();
    expect(screen.getByTestId('assemble-stage')).toBeTruthy();
  });

  it('lets Free switch Build tabs without reading or writing a saved default', () => {
    const key = STORAGE_KEYS.BUILD_TAB;
    localStorage.setItem(key, JSON.stringify('rebuild'));
    personalization.canMark = false;
    renderBuild();

    expect(screen.getByRole('tab', { name: /Implement/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('tab', { name: /Type-along/ }));
    expect(screen.getByRole('tab', { name: /Type-along/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(localStorage.getItem(key)).toBe(JSON.stringify('rebuild'));
  });

  it('unmounts the hidden panes too, not just the visible one', () => {
    access.value = { state: 'locked', reason: 'sign-in' };
    renderBuild();
    // Panes here are mounted-and-hidden, so a tab-level gate alone would leave
    // a live typing session running behind the notice.
    expect(screen.queryByTestId('recall-pane')).toBeNull();
    expect(screen.queryByTestId('typealong-pane')).toBeNull();
    expect(screen.queryByTestId('assemble-stage')).toBeNull();
    expect(screen.getByTestId('build-studio-locked')).toBeTruthy();
  });

  it('keeps the mode rail visible so the node never reads as broken', () => {
    access.value = { state: 'locked', reason: 'plan' };
    renderBuild();
    expect(screen.getByRole('tablist', { name: 'Build mode' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toHaveLength(3);
  });

  it('names the drill the active tab is offering', () => {
    access.value = { state: 'locked', reason: 'sign-in' };
    renderBuild('rebuild');
    const notice = screen.getByTestId('practice-locked-notice');
    expect(notice.getAttribute('data-drill')).toBe('Rebuild');
    expect(notice.getAttribute('data-access')).toBe('locked:sign-in');
  });

  it('drops the assemble mode tabs from the header along with the drill', () => {
    renderBuild('rebuild');
    expect(screen.getByTestId('assemble-mode-tabs')).toBeTruthy();
    cleanup();

    access.value = { state: 'locked', reason: 'sign-in' };
    renderBuild('rebuild');
    expect(screen.queryByTestId('assemble-mode-tabs')).toBeNull();
  });

  it('gates the no-tabs fallback, which is a recall drill of its own', () => {
    studio.reference = '   ';
    studio.hasReassemble = false;
    access.value = { state: 'locked', reason: 'sign-in' };
    renderBuild();
    expect(screen.queryByTestId('recall-pane')).toBeNull();
    expect(screen.getByTestId('build-studio-locked')).toBeTruthy();
  });

  it('holds every pane shut while entitlements resolve', () => {
    access.value = { state: 'resolving' };
    renderBuild();
    expect(screen.queryByTestId('typealong-pane')).toBeNull();
    expect(screen.getByTestId('build-studio-locked')).toBeTruthy();
  });
});
