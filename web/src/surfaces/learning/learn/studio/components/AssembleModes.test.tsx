/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSEMBLE_BLOCKS_DEFAULT } from '@/lib/editor/resizeSplit';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useAssembleLayoutPrefs } from '@/store/user-prefs/assembleLayoutPrefs';
import { AssembleModes } from './AssembleModes';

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

const media = vi.hoisted(() => ({ sideBySide: true }));
const assembleMode = vi.hoisted(() => ({
  mode: 'blocks' as 'blocks' | 'blanks' | 'parsons',
  setMode: vi.fn(),
  solved: false,
  markSolved: vi.fn(),
}));
const studio = vi.hoisted(() => ({
  reference: 'func main() {}' as string | null,
  pieces: [
    { id: 'a', code: 'a := 1', role: 'stmt' },
    { id: 'b', code: 'b := 2', role: 'stmt' },
  ] as Array<{ id: string; code: string; role: string }> | null,
  sourceState: 'ready' as 'ready' | 'loading' | 'failed',
  retrySource: vi.fn(),
  onReassembleComplete: vi.fn(),
}));
const parsons = vi.hoisted(() => ({ onComplete: null as null | (() => void) }));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    reference: studio.reference,
    active: 0,
    code: { lang: 'go' },
    sourceState: studio.sourceState,
    retrySource: studio.retrySource,
  }),
  useCodeStudioPhase: () => ({
    pieces: studio.pieces,
    reassembleKey: 0,
    onReassembleComplete: studio.onReassembleComplete,
  }),
}));

vi.mock('@linearbits/code-puzzle/ReassemblePane', () => ({
  ReassemblePane: ({ onComplete }: { onComplete: () => void }) => {
    parsons.onComplete = onComplete;
    return <div data-testid="parsons-pane" />;
  },
}));

vi.mock('./assemble/assembleModeContext', () => ({
  useAssembleMode: () => assembleMode,
}));

vi.mock('./assemble/shared', () => ({
  BlocksMode: () => <div data-testid="blocks-mode">BlocksMode</div>,
  BlanksMode: () => <div data-testid="blanks-mode">BlanksMode</div>,
}));

vi.mock('./assemble/RushMode', () => ({
  RushMode: () => <div data-testid="rush-mode">RushMode</div>,
}));

vi.mock('@/lib/utils/useMediaQuery', () => ({
  useMediaQuery: () => media.sideBySide,
}));

function PrefsProbe({
  onReady,
}: {
  onReady: (api: ReturnType<typeof useAssembleLayoutPrefs>) => void;
}) {
  const api = useAssembleLayoutPrefs();
  onReady(api);
  return null;
}

const item = { id: 'two-sum', title: 'Two Sum', tags: [], kind: 'problem' } as unknown as Item;

/** AssembleModes reads its item id from the canvas to key the practice gate. */
function renderModes() {
  return render(
    <CanvasStaticProvider value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}>
      <AssembleModes />
    </CanvasStaticProvider>,
  );
}

describe('AssembleModes', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.ASSEMBLE_LAYOUT);
    access.value = { state: 'open' };
    media.sideBySide = true;
    assembleMode.mode = 'blocks';
    studio.reference = 'func main() {}';
    studio.sourceState = 'ready';
    studio.retrySource.mockClear();
    studio.pieces = [
      { id: 'a', code: 'a := 1', role: 'stmt' },
      { id: 'b', code: 'b := 2', role: 'stmt' },
    ];
    // Reset persisted split via the prefs store (singleton).
    let reset: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    render(
      <PrefsProbe
        onReady={(api) => {
          reset = api;
        }}
      />,
    );
    act(() => {
      reset?.[1]({ blocksPct: ASSEMBLE_BLOCKS_DEFAULT });
    });
  });

  it('renders a resizable Blocks/Rush split on wide viewports', () => {
    renderModes();
    expect(screen.getByTestId('blocks-mode')).toBeTruthy();
    expect(screen.getByTestId('rush-mode')).toBeTruthy();
    expect(screen.getByRole('separator', { name: 'Resize Blocks and Rush columns' })).toBeTruthy();
  });

  it('stacks Blocks and Rush without a separator on narrow viewports', () => {
    media.sideBySide = false;
    renderModes();
    expect(screen.getByTestId('blocks-mode')).toBeTruthy();
    expect(screen.getByTestId('rush-mode')).toBeTruthy();
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('keeps Blocks/Rush mounted when crossing the side-by-side breakpoint', () => {
    const { rerender } = renderModes();
    const blocks = screen.getByTestId('blocks-mode');
    const rush = screen.getByTestId('rush-mode');

    media.sideBySide = false;
    rerender(
      <CanvasStaticProvider
        value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}
      >
        <AssembleModes />
      </CanvasStaticProvider>,
    );
    expect(screen.getByTestId('blocks-mode')).toBe(blocks);
    expect(screen.getByTestId('rush-mode')).toBe(rush);

    media.sideBySide = true;
    rerender(
      <CanvasStaticProvider
        value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}
      >
        <AssembleModes />
      </CanvasStaticProvider>,
    );
    expect(screen.getByTestId('blocks-mode')).toBe(blocks);
    expect(screen.getByTestId('rush-mode')).toBe(rush);
    expect(screen.getByRole('separator', { name: 'Resize Blocks and Rush columns' })).toBeTruthy();
  });

  it('shows empty state when there is nothing to assemble', () => {
    studio.pieces = null;
    renderModes();
    expect(screen.getByText('Nothing to assemble')).toBeTruthy();
    expect(screen.queryByTestId('blocks-mode')).toBeNull();
  });

  it('says the source is loading rather than that there is nothing to assemble', () => {
    studio.reference = '';
    studio.pieces = null;
    studio.sourceState = 'loading';
    renderModes();
    expect(screen.getByText(/Preparing practice/)).toBeTruthy();
    expect(screen.queryByText('Nothing to assemble')).toBeNull();
  });

  it('offers Try again when the source failed to load', () => {
    studio.reference = '';
    studio.pieces = null;
    studio.sourceState = 'failed';
    renderModes();
    expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy();
    expect(screen.queryByText('Nothing to assemble')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(studio.retrySource).toHaveBeenCalledTimes(1);
  });

  it('applies persisted blocksPct as the Blocks column width', () => {
    let api: ReturnType<typeof useAssembleLayoutPrefs> | null = null;
    render(
      <PrefsProbe
        onReady={(next) => {
          api = next;
        }}
      />,
    );
    act(() => {
      api?.[1]({ blocksPct: 55 });
    });

    renderModes();
    expect(screen.getByTestId('assemble-blocks-col').style.width).toBe('55%');
  });

  // The studio phase's handler persists Recall, clears progress and starts the
  // recall stopwatch; solving the Build puzzle must only mark the drill solved.
  it('completes the Structure drill into the assemble context, not the studio phase', () => {
    assembleMode.mode = 'parsons';
    assembleMode.markSolved.mockClear();
    studio.onReassembleComplete.mockClear();
    renderModes();
    expect(screen.getByTestId('parsons-pane')).toBeTruthy();

    act(() => parsons.onComplete?.());
    expect(assembleMode.markSolved).toHaveBeenCalledTimes(1);
    expect(studio.onReassembleComplete).not.toHaveBeenCalled();
  });

  it('renders blanks mode without the Blocks/Rush split', () => {
    assembleMode.mode = 'blanks';
    renderModes();
    expect(screen.getByTestId('blanks-mode')).toBeTruthy();
    expect(screen.getByTestId('assemble-piece-summary').textContent).toContain('Fill Blanks');
    expect(screen.getByTestId('assemble-piece-summary').textContent).toContain('2 code blocks');
    expect(screen.queryByTestId('blocks-mode')).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
  });

  describe('practice gate', () => {
    it('withholds every mode from one place', () => {
      access.value = { state: 'locked', reason: 'plan' };
      for (const mode of ['blocks', 'blanks'] as const) {
        assembleMode.mode = mode;
        const { unmount } = renderModes();
        expect(screen.queryByTestId('blocks-mode')).toBeNull();
        expect(screen.queryByTestId('rush-mode')).toBeNull();
        expect(screen.queryByTestId('blanks-mode')).toBeNull();
        const notice = screen.getByTestId('practice-locked-notice');
        expect(notice.getAttribute('data-drill')).toBe('Assemble');
        expect(notice.getAttribute('data-access')).toBe('locked:plan');
        unmount();
      }
    });

    it('publishes the reason itself, for hosts mounted outside a gate', () => {
      access.value = { state: 'locked', reason: 'sign-in' };
      renderModes();
      expect(screen.getByTestId('practice-locked-notice').getAttribute('data-access')).toBe(
        'locked:sign-in',
      );
    });

    it('still reports missing pieces rather than pitching an absent drill', () => {
      access.value = { state: 'locked', reason: 'sign-in' };
      studio.pieces = null;
      renderModes();
      expect(screen.getByText('Nothing to assemble')).toBeTruthy();
      expect(screen.queryByTestId('practice-locked-notice')).toBeNull();
    });

    it('holds the drill shut while entitlements resolve', () => {
      access.value = { state: 'resolving' };
      renderModes();
      expect(screen.queryByTestId('blocks-mode')).toBeNull();
      expect(screen.getByTestId('assemble-locked')).toBeTruthy();
    });
  });
});
