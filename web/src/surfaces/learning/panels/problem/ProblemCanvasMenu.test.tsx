// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { ProblemCanvasMenu } from './ProblemCanvasMenu';

const mocks = vi.hoisted(() => ({
  enterCanvas: vi.fn(),
  setPendingCanvasAddition: vi.fn(),
  hasNav: true,
}));

const flagsOff = vi.hoisted(() => new Set<string>());
const canvasPlan = vi.hoisted(() => ({ locked: false, prompt: vi.fn(), planName: 'Pro' }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: (feature: string) => {
    expect(feature).toBe('canvas');
    return canvasPlan;
  },
}));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});

vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => (mocks.hasNav ? { enterCanvas: mocks.enterCanvas } : null),
}));

vi.mock('@/store/canvas/pendingProblemDrop', () => ({
  setPendingCanvasAddition: (...args: any[]) => mocks.setPendingCanvasAddition(...args),
}));

describe('ProblemCanvasMenu', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.hasNav = true;
    flagsOff.clear();
    canvasPlan.locked = false;
  });

  const renderMenu = () => render(<ProblemCanvasMenu itemId="two-sum" itemTitle="Two Sum" />);
  const face = () => screen.getByRole('link', { name: /Open your study canvas/i });
  const chevron = () => screen.getByRole('button', { name: 'Canvas options' });

  it('is one labelled split control: the Canvas face and its options chevron', () => {
    renderMenu();
    const group = screen.getByRole('group', { name: 'Study canvas' });
    expect(group.contains(face())).toBe(true);
    expect(group.contains(chevron())).toBe(true);
    expect(face().textContent).toBe('Canvas');
    expect(face().getAttribute('href')).toBe('/interview?view=ideas&canvas=two-sum');
    expect(chevron().getAttribute('aria-haspopup')).toBe('menu');
    expect(chevron().getAttribute('aria-expanded')).toBe('false');
  });

  it('wears the Pro lock when the plan lacks canvas, and asks instead of opening', () => {
    canvasPlan.locked = true;
    renderMenu();
    const main = screen.getByRole('link', { name: /Open your study canvas — comes with Pro/i });
    expect(main.querySelector('[data-pro-lock="lock"]')).toBeTruthy();

    fireEvent.click(main);
    expect(canvasPlan.prompt).toHaveBeenCalledTimes(1);
    expect(mocks.enterCanvas).not.toHaveBeenCalled();

    // A modified click is still gated: no new tab onto the plan wall.
    expect(fireEvent.click(main, { metaKey: true })).toBe(false);
    expect(canvasPlan.prompt).toHaveBeenCalledTimes(2);

    fireEvent.click(chevron());
    fireEvent.click(screen.getByRole('menuitem', { name: /Problem card/i }));
    expect(canvasPlan.prompt).toHaveBeenCalledTimes(3);
    expect(mocks.setPendingCanvasAddition).not.toHaveBeenCalled();
  });

  it('gates a middle click on either new-tab link while locked', () => {
    canvasPlan.locked = true;
    renderMenu();
    const middle = (el: Element) =>
      fireEvent(el, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));
    expect(middle(face())).toBe(false);
    expect(canvasPlan.prompt).toHaveBeenCalledTimes(1);

    fireEvent.click(chevron());
    expect(middle(screen.getByRole('menuitem', { name: /Open in a new tab/i }))).toBe(false);
    expect(canvasPlan.prompt).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('draws no lock while the plan includes canvas', () => {
    renderMenu();
    expect(document.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('renders only while study canvases are switched on', () => {
    const on = renderMenu();
    expect(face()).toBeTruthy();
    on.unmount();

    flagsOff.add('study_canvas');
    const { container } = renderMenu();
    expect(container.innerHTML).toBe('');
  });

  it('opens the problem’s own study canvas on a plain click, adding nothing to the board', () => {
    renderMenu();
    expect(fireEvent.click(face())).toBe(false);
    expect(mocks.setPendingCanvasAddition).not.toHaveBeenCalled();
    expect(mocks.enterCanvas).toHaveBeenCalledWith({ view: 'ideas', canvas: 'two-sum' });
  });

  it('leaves a modified click to the browser so it opens a new tab', () => {
    renderMenu();
    expect(fireEvent.click(face(), { metaKey: true })).toBe(true);
    expect(fireEvent.click(face(), { ctrlKey: true })).toBe(true);
    expect(mocks.enterCanvas).not.toHaveBeenCalled();
  });

  it('opens the study canvas page outside the workspace', () => {
    mocks.hasNav = false;
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    renderMenu();
    fireEvent.click(face());
    expect(assign).toHaveBeenCalledWith('/interview?view=ideas&canvas=two-sum');
    assign.mockRestore();
  });

  it('offers the study canvas here or in a new tab from the menu', () => {
    renderMenu();
    fireEvent.click(chevron());
    expect(chevron().getAttribute('aria-expanded')).toBe('true');
    const newTab = screen.getByRole('menuitem', { name: /Open in a new tab/i });
    expect(newTab.getAttribute('href')).toBe('/interview?view=ideas&canvas=two-sum');
    expect(newTab.getAttribute('target')).toBe('_blank');
    expect(newTab.getAttribute('rel')).toBe('noopener noreferrer');
    fireEvent.click(screen.getByRole('menuitem', { name: /Open study canvas/i }));
    expect(mocks.enterCanvas).toHaveBeenCalledWith({ view: 'ideas', canvas: 'two-sum' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('sends the full topic bundle to the idea board', () => {
    renderMenu();
    fireEvent.click(chevron());
    expect(screen.getByRole('menu', { name: 'Canvas' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: /1-Click Topic Bundle/i }));

    expect(mocks.setPendingCanvasAddition).toHaveBeenCalledWith({
      kind: 'bundle',
      id: 'two-sum',
      title: 'Two Sum',
      target: 'ideas',
    });
    expect(mocks.enterCanvas).toHaveBeenCalledWith({ view: 'ideas' });
  });

  it('opens the board page when sent from outside the workspace', () => {
    mocks.hasNav = false;
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    renderMenu();
    fireEvent.click(chevron());
    fireEvent.click(screen.getByRole('menuitem', { name: /Memory scene/i }));

    expect(mocks.setPendingCanvasAddition).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'scene', id: 'two-sum', target: 'ideas' }),
    );
    expect(assign).toHaveBeenCalledWith('/interview?view=ideas');
    assign.mockRestore();
  });

  it('has no canvas grid option — everything goes to the one board', () => {
    renderMenu();
    fireEvent.click(chevron());
    expect(screen.queryByRole('menuitem', { name: /Canvas Node/i })).toBeNull();
  });

  it('moves focus into the menu on open and roves with the arrow keys', () => {
    renderMenu();
    fireEvent.click(chevron());
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(6);
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1]!, { key: 'End' });
    expect(document.activeElement).toBe(items[items.length - 1]);
    fireEvent.keyDown(items[items.length - 1]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[items.length - 1]);
    fireEvent.keyDown(items[items.length - 1]!, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
  });

  it('opens from the chevron with ArrowUp onto the last item', () => {
    renderMenu();
    fireEvent.keyDown(chevron(), { key: 'ArrowUp' });
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[items.length - 1]);
  });

  it('jumps by typed letters', () => {
    renderMenu();
    fireEvent.click(chevron());
    fireEvent.keyDown(document.activeElement!, { key: 'm' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Memory scene/i }));
    fireEvent.keyDown(document.activeElement!, { key: 'a' });
    // "ma" matches nothing, so focus stays put.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Memory scene/i }));
  });

  it('closes on Escape and returns focus to the chevron', () => {
    renderMenu();
    fireEvent.click(chevron());
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0]!, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(chevron());
  });

  it('closes on a click away', () => {
    renderMenu();
    fireEvent.click(chevron());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
