/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SnippetRunLauncher } from './SnippetRunLauncher';

const runnerSnippetSupportedMock = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/lib/run/runnerSnippetSupport', () => ({
  runnerSnippetSupported: runnerSnippetSupportedMock,
}));

// Quick Scratch is the only thing Edit & Run opens.
const openQuickScratch = vi.hoisted(() => vi.fn());
vi.mock('@/store/learn/quickScratchStore', () => ({ openQuickScratch }));

// The catalog: which ids are real items (and their titles).
const catalog = vi.hoisted(() => ({
  items: { 'two-sum': { id: 'two-sum', title: 'Two Sum' } } as Record<
    string,
    { id: string; title: string }
  >,
}));
vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  useCatalogItem: (id: string) => (id ? catalog.items[id] : undefined),
}));

// Practice access for the item the snippet belongs to. This surface is the
// lesson reader, which is deliberately ungated, so the launcher must ask.
const accessState = vi.hoisted(() => ({
  current: { state: 'open' } as { state: 'open' } | { state: 'locked'; reason: 'sign-in' | 'plan' },
  /** Every id the launcher asked the catalog about. */
  askedFor: [] as string[],
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) => {
      accessState.askedFor.push(itemId);
      return accessState.current;
    },
  };
});

const scratchPlan = vi.hoisted(() => ({ locked: false, prompt: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanPrompt: () => ({
    locked: scratchPlan.locked,
    prompt: scratchPlan.prompt,
    planName: 'Pro',
  }),
}));
const promptLockedAccess = vi.hoisted(() => vi.fn());
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

const useIsMobileMock = vi.fn(() => false);
vi.mock('@/lib/utils/useMediaQuery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/utils/useMediaQuery')>();
  return {
    ...actual,
    useIsMobile: () => useIsMobileMock(),
  };
});

type OpenRequest = {
  snippet: {
    snippet: { key: string; itemId: string; lang: string; source: string; gateItemId?: string };
    seedDraft: string;
    lesson?: { lessonId: string; lessonTitle?: string; blockId?: string };
    problemId?: string;
    problemTitle?: string;
  };
};

function lastRequest(): OpenRequest['snippet'] {
  const call = openQuickScratch.mock.calls.at(-1)?.[0] as OpenRequest | undefined;
  if (!call) throw new Error('Quick Scratch was not opened');
  return call.snippet;
}

describe('SnippetRunLauncher', () => {
  beforeEach(() => {
    localStorage.clear();
    useIsMobileMock.mockReturnValue(false);
    runnerSnippetSupportedMock.mockResolvedValue(true);
    accessState.current = { state: 'open' };
    accessState.askedFor = [];
    openQuickScratch.mockReset();
    flags.off.clear();
    scratchPlan.locked = false;
    scratchPlan.prompt.mockReset();
    promptLockedAccess.mockReset();
  });

  it('falls back to the Run page, never Quick Scratch, while the scratch flag is off', async () => {
    flags.off.add('scratch');
    const onOpenRunPage = vi.fn();
    const { rerender } = render(
      <SnippetRunLauncher code="print(1)" lang="python" itemId="snip-off" />,
    );
    await waitFor(() => expect(runnerSnippetSupportedMock).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /edit & run/i })).toBeNull();

    rerender(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-off"
        onOpenRunPage={onOpenRunPage}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open Run workspace' }));
    expect(onOpenRunPage).toHaveBeenCalledTimes(1);
    expect(openQuickScratch).not.toHaveBeenCalled();
  });

  it('opens the snippet’s scratch in Quick Scratch instead of a runner dialog', async () => {
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-open"
        run={{ stdin: '3\n', expectedStdout: '1\n' }}
      />,
    );
    const trigger = await screen.findByRole('button', { name: /edit & run/i });
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(trigger);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(openQuickScratch).toHaveBeenCalledTimes(1);
    expect(lastRequest()).toMatchObject({
      snippet: {
        key: 'snippet:snip-open:python',
        itemId: 'snip-open',
        lang: 'python',
        source: 'print(1)',
        stdin: '3\n',
        expectedStdout: '1\n',
      },
      seedDraft: 'print(1)',
    });
  });

  it('binds a lesson snippet to its lesson and block', async () => {
    catalog.items['go-basics'] = { id: 'go-basics', title: 'Go basics' };
    render(
      <SnippetRunLauncher
        code="fmt.Println(1)"
        lang="go"
        itemId="lesson-go-basics-hello"
        gateItemId="go-basics"
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /edit & run/i }));
    expect(lastRequest().lesson).toEqual({
      lessonId: 'go-basics',
      lessonTitle: 'Go basics',
      blockId: 'hello',
    });
    expect(lastRequest().snippet.gateItemId).toBe('go-basics');
    expect(lastRequest().problemId).toBeUndefined();
  });

  it('binds a problem-page snippet to that problem', async () => {
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="aside-two-sum"
        gateItemId="two-sum"
        onOpenRunPage={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /edit & run/i }));
    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: /edit & run in scratch/i }));
    expect(lastRequest()).toMatchObject({ problemId: 'two-sum', problemTitle: 'Two Sum' });
  });

  it('asks the practice gate about the catalog item, not the persistence key', async () => {
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="ref-two-sum"
        gateItemId="two-sum"
      />,
    );
    await screen.findByRole('button', { name: /edit & run/i });
    expect(accessState.askedFor).toContain('two-sum');
    expect(accessState.askedFor).not.toContain('ref-two-sum');
  });

  it('falls back to itemId only when the catalog knows it as a real item', async () => {
    render(<SnippetRunLauncher code="print(1)" lang="python" itemId="two-sum" />);
    await screen.findByRole('button', { name: /edit & run/i });
    expect(accessState.askedFor).toContain('two-sum');
  });

  it('never asks the gate about a prefixed key with no catalog id', async () => {
    render(<SnippetRunLauncher code="print(1)" lang="python" itemId="aside-two-sum" />);
    await screen.findByRole('button', { name: /edit & run/i });
    expect(accessState.askedFor).not.toContain('aside-two-sum');
  });

  it('offers phones a compact control when the snippet is certified and open', async () => {
    useIsMobileMock.mockReturnValue(true);
    render(<SnippetRunLauncher code="print(1)" lang="python" itemId="snip-mobile" />);
    const trigger = await screen.findByRole('button', {
      name: /edit and run this snippet in scratch/i,
    });
    fireEvent.click(trigger);
    expect(openQuickScratch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('pins the Pro lock to Edit & Run once the gate resolves locked, and prompts instead of opening', async () => {
    accessState.current = { state: 'locked', reason: 'plan' };
    render(
      <SnippetRunLauncher code="print(1)" lang="python" itemId="snip-lock" gateItemId="two-sum" />,
    );
    const trigger = await screen.findByRole('button', { name: 'Edit & Run (locked)' });
    expect(trigger.querySelector('svg:not([data-pro-lock])')).not.toBeNull();
    expect(trigger.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(trigger);
    expect(promptLockedAccess).toHaveBeenCalledWith(expect.objectContaining({ reason: 'plan' }));
    expect(openQuickScratch).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens Scratch on every plan: pads save in this browser without Pro', async () => {
    scratchPlan.locked = true;
    const onOpenRunPage = vi.fn();
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-pad"
        gateItemId="two-sum"
        onOpenRunPage={onOpenRunPage}
      />,
    );
    const trigger = await screen.findByRole('button', { name: 'Edit & Run' });
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: 'Edit & Run actions' });
    const item = within(menu).getByRole('menuitem', { name: /edit & run in scratch/i });
    expect(item.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(item);
    expect(scratchPlan.prompt).not.toHaveBeenCalled();
    expect(openQuickScratch).toHaveBeenCalledTimes(1);
  });

  it('shows no lock while the gate is resolving or open', async () => {
    accessState.current = { state: 'resolving' } as unknown as typeof accessState.current;
    const { rerender } = render(
      <SnippetRunLauncher code="print(1)" lang="python" itemId="snip-wait" gateItemId="two-sum" />,
    );
    const trigger = await screen.findByRole('button', { name: 'Edit & Run' });
    expect(trigger.querySelector('[data-pro-lock]')).toBeNull();

    accessState.current = { state: 'open' };
    rerender(
      <SnippetRunLauncher code="print(1)" lang="python" itemId="snip-wait" gateItemId="two-sum" />,
    );
    expect(
      screen.getByRole('button', { name: 'Edit & Run' }).querySelector('[data-pro-lock]'),
    ).toBe(null);
  });

  it('hides the phone control when the gate is locked', async () => {
    useIsMobileMock.mockReturnValue(true);
    accessState.current = { state: 'locked', reason: 'plan' };
    render(
      <SnippetRunLauncher code="print(1)" lang="python" itemId="aside-x" gateItemId="two-sum" />,
    );
    await waitFor(() => expect(runnerSnippetSupportedMock).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('defaults an uncertified snippet to no executable launcher', async () => {
    runnerSnippetSupportedMock.mockResolvedValue(false);
    render(<SnippetRunLauncher code="print(1)" lang="python" itemId="snip-hidden" />);
    await waitFor(() => expect(runnerSnippetSupportedMock).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /edit & run/i })).toBeNull();
  });

  it('keeps only the Run workspace action for an uncertified problem snippet, phones included', async () => {
    runnerSnippetSupportedMock.mockResolvedValue(false);
    const onOpenRunPage = vi.fn();
    const { rerender } = render(
      <SnippetRunLauncher
        code="def solve(): pass"
        lang="python"
        itemId="problem-reference"
        onOpenRunPage={onOpenRunPage}
      />,
    );
    const trigger = await screen.findByRole('button', { name: /open run workspace/i });
    expect(trigger.getAttribute('aria-haspopup')).toBeNull();
    fireEvent.click(trigger);
    expect(onOpenRunPage).toHaveBeenCalledTimes(1);
    expect(openQuickScratch).not.toHaveBeenCalled();

    useIsMobileMock.mockReturnValue(true);
    rerender(
      <SnippetRunLauncher
        code="def solve(): pass"
        lang="python"
        itemId="problem-reference"
        onOpenRunPage={onOpenRunPage}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /open run workspace/i }));
    expect(onOpenRunPage).toHaveBeenCalledTimes(2);
    expect(openQuickScratch).not.toHaveBeenCalled();
  });

  it('opens Scratch from the two-action menu', async () => {
    const onOpenRunPage = vi.fn();
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-menu-scratch"
        onOpenRunPage={onOpenRunPage}
      />,
    );

    const trigger = await screen.findByRole('button', { name: /edit & run/i });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);

    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
    fireEvent.click(within(menu).getByRole('menuitem', { name: /edit & run in scratch/i }));

    expect(openQuickScratch).toHaveBeenCalledTimes(1);
    expect(onOpenRunPage).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu', { name: 'Edit & Run actions' })).toBeNull();
  });

  it('opens the full Run workspace from the two-action menu', async () => {
    const onOpenRunPage = vi.fn();
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-menu-workspace"
        onOpenRunPage={onOpenRunPage}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /edit & run/i }));
    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: /open run workspace/i }));

    expect(onOpenRunPage).toHaveBeenCalledTimes(1);
    expect(openQuickScratch).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu', { name: 'Edit & Run actions' })).toBeNull();
  });

  it('supports arrow-key menu navigation and restores trigger focus on Escape', async () => {
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-menu-keys"
        onOpenRunPage={vi.fn()}
      />,
    );

    const trigger = await screen.findByRole('button', { name: /edit & run/i });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    const items = within(menu).getAllByRole('menuitem');
    await waitFor(() => expect(document.activeElement).toBe(items[0]));

    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1]!, { key: 'Escape' });

    expect(screen.queryByRole('menu', { name: 'Edit & Run actions' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes the menu on Tab without cancelling native focus movement', async () => {
    render(
      <SnippetRunLauncher
        code="print(1)"
        lang="python"
        itemId="snip-menu-tab"
        onOpenRunPage={vi.fn()}
      />,
    );

    const trigger = await screen.findByRole('button', { name: /edit & run/i });
    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    const firstItem = within(menu).getAllByRole('menuitem')[0]!;
    firstItem.focus();

    expect(fireEvent.keyDown(firstItem, { key: 'Tab' })).toBe(true);
    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Edit & Run actions' })).toBeNull(),
    );
    expect(document.activeElement).not.toBe(trigger);
  });
});
