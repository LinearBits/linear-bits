/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AnimationVariantContext } from '@/shell/animationVariantContext';
import { CanvasStaticContext, type CanvasStatic } from './CanvasContext';

vi.mock('./ui', () => ({ CanvasToolbar: () => null, UnifiedRightSidebar: () => null }));
vi.mock('@/components/shared/surfaceSlots', () => ({
  HeaderStepSlot: () => null,
  ProblemPagerSlot: () => null,
}));
vi.mock('@/shell/VariantSwitcher', () => ({
  VariantSwitcher: ({ onSelect, surface }: { onSelect: (id: string) => void; surface: string }) => (
    <button type="button" tabIndex={0} data-surface={surface} onClick={() => onSelect('recursive')}>
      Recursive
    </button>
  ),
}));

import { CanvasStageChrome } from './CanvasStageChrome';

afterEach(cleanup);

const canvasStatic = {
  item: { id: 'binary-search', title: 'Binary Search', pluginId: 'binary-search' },
} as unknown as CanvasStatic;

function renderChrome(consoleMode: boolean) {
  const onSelectAnimation = vi.fn();
  render(
    <CanvasStaticContext.Provider value={canvasStatic}>
      <AnimationVariantContext.Provider value={{ activeAnimationId: undefined, onSelectAnimation }}>
        <CanvasStageChrome
          consoleMode={consoleMode}
          lock={false}
          showRightSidebar
          onToggleLock={vi.fn()}
          onTidy={vi.fn()}
        >
          <p>board</p>
        </CanvasStageChrome>
      </AnimationVariantContext.Provider>
    </CanvasStaticContext.Provider>,
  );
  return onSelectAnimation;
}

it('keeps the animation variants inside the problem header, beside its tools', async () => {
  const onSelectAnimation = renderChrome(false);
  const choice = await within(screen.getByRole('banner')).findByRole('button', {
    name: 'Recursive',
  });
  expect(choice.dataset.surface).toBe('bar');
  fireEvent.click(choice);
  expect(onSelectAnimation).toHaveBeenCalledWith('recursive');
  expect(screen.getAllByRole('button', { name: 'Recursive' })).toHaveLength(1);
});

it('floats the variants over the board when there is no problem header', async () => {
  renderChrome(true);
  const choice = await screen.findByRole('button', { name: 'Recursive' });
  expect(screen.queryByRole('banner')).toBeNull();
  expect(choice.dataset.surface).toBe('floating');
});
