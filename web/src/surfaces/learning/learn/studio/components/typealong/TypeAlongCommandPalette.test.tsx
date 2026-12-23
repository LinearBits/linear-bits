// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({
  allowed: false,
  planName: 'Pro',
  request: vi.fn(),
  scroll: vi.fn(),
  patch: vi.fn(),
  memoryNotes: new Map<number, unknown>() as ReadonlyMap<number, unknown> | null,
}));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: access.allowed,
    planName: access.planName,
    requestAccess: access.request,
  }),
}));
vi.mock('./useMemoryRoomNotes', () => ({
  useMemoryRoomNotes: () => access.memoryNotes,
}));
vi.mock('@/store/typealong/typeAlongSession', () => ({
  beginPick: vi.fn(),
  linesTracked: () => true,
  patchPrefs: access.patch,
  restartSession: vi.fn(),
  setPracticeOpen: vi.fn(),
  startSessionAt: vi.fn(),
  startSessionAtLine: vi.fn(),
  setFlowMode: vi.fn(),
  setPeek: vi.fn(),
  useTypeAlongPrefs: () => ({ blind: false, focusSpotlight: 0 }),
  useTypeAlongSessionSelector: (_id: string, selector: (session: unknown) => unknown) =>
    selector({ state: { source: 'code' }, inputs: { itemId: 'two-sum' } }),
}));
vi.mock('@linearbits/typealong/typeAlongSections', () => ({
  sectionize: () => [{ title: 'Private section' }],
}));
vi.mock('./typeAlongScroll', () => ({
  scrollToSection: access.scroll,
}));
vi.mock('@/lib/utils/useBodyScrollLock', () => ({ useBodyScrollLock: vi.fn() }));

import { TypeAlongCommandPalette } from './TypeAlongCommandPalette';

beforeEach(() => {
  access.allowed = false;
  access.planName = 'Pro';
  access.memoryNotes = new Map();
  access.request.mockClear();
  access.scroll.mockClear();
  access.patch.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

function openPalette() {
  const trigger = screen.getByRole('button', { name: 'Focus type-along' });
  trigger.focus();
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
}

it('keeps section names and jumps behind Pro in the keyboard palette', () => {
  const page = render(
    <div className="tal-canvas">
      <button tabIndex={0} type="button">
        Focus type-along
      </button>
      <TypeAlongCommandPalette sessionId="test" />
    </div>,
  );
  openPalette();
  expect(screen.queryByText('Go to: Private section')).toBeNull();
  fireEvent.click(screen.getByRole('option', { name: /Jump to a code section with Pro/ }));
  expect(access.request).toHaveBeenCalledTimes(1);
  expect(access.scroll).not.toHaveBeenCalled();

  access.allowed = true;
  page.rerender(
    <div className="tal-canvas">
      <button tabIndex={0} type="button">
        Focus type-along
      </button>
      <TypeAlongCommandPalette sessionId="test" />
    </div>,
  );
  openPalette();
  fireEvent.click(screen.getByRole('option', { name: /Go to: Private section/ }));
  expect(access.scroll).toHaveBeenCalledWith(expect.anything(), 'test', 0);
});

it('names the resolved plan and keeps memory room cues toggleable without code insights', () => {
  access.planName = 'Starter';
  access.memoryNotes = new Map([[3, { text: 'cue' }]]);
  render(
    <div className="tal-canvas">
      <button tabIndex={0} type="button">
        Focus type-along
      </button>
      <TypeAlongCommandPalette sessionId="test" />
    </div>,
  );
  openPalette();
  expect(screen.getByRole('option', { name: /Jump to a code section with Starter/ })).toBeTruthy();
  expect(screen.getByRole('option', { name: /Line explanations with Starter/ })).toBeTruthy();

  // The same pref shows this source's memory room cues, which stay open.
  fireEvent.click(screen.getByRole('option', { name: /Enable In-code notes/ }));
  expect(access.patch).toHaveBeenCalledWith({ sectionNotes: true });
  expect(access.request).not.toHaveBeenCalled();
});

it('locks in-code notes where the source has no memory room cues', () => {
  render(
    <div className="tal-canvas">
      <button tabIndex={0} type="button">
        Focus type-along
      </button>
      <TypeAlongCommandPalette sessionId="test" />
    </div>,
  );
  openPalette();
  fireEvent.click(screen.getByRole('option', { name: /In-code notes with Pro/ }));
  expect(access.request).toHaveBeenCalledTimes(1);
  expect(access.patch).not.toHaveBeenCalled();
});
