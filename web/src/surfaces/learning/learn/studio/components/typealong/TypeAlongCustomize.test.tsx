// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const insights = vi.hoisted(() => ({ allowed: false, request: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: 'Starter',
    requestAccess: insights.request,
  }),
}));
const prefs = vi.hoisted(() => ({ patch: vi.fn() }));
vi.mock('@/store/typealong/typeAlongSession', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/typealong/typeAlongSession')>()),
  patchPrefs: prefs.patch,
}));

import { TypeAlongCustomize } from './TypeAlongCustomize';

beforeEach(() => {
  insights.allowed = false;
  insights.request.mockClear();
  prefs.patch.mockClear();
});
afterEach(cleanup);

function openCustomize() {
  fireEvent.click(
    screen.getByRole('button', { name: 'Customize the drill — toggles for every feature' }),
  );
}

it('keeps in-code notes toggleable where memory room cues stand in for the Pro notes', () => {
  render(<TypeAlongCustomize sectionNotesLocked={false} />);
  openCustomize();

  fireEvent.click(screen.getByRole('switch', { name: 'In-code notes' }));
  expect(prefs.patch).toHaveBeenCalledWith(
    expect.objectContaining({ sectionNotes: expect.any(Boolean) }),
  );
  expect(insights.request).not.toHaveBeenCalled();

  // Line explanations are code insights only, so they stay behind the plan.
  fireEvent.click(screen.getByRole('switch', { name: 'Line explanations with Starter' }));
  expect(insights.request).toHaveBeenCalledTimes(1);
});

it('locks in-code notes, naming the plan, where the source has no memory room cues', () => {
  render(<TypeAlongCustomize sectionNotesLocked />);
  openCustomize();

  const notes = screen.getByRole('switch', { name: 'In-code notes with Starter' });
  expect(notes.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(notes);
  expect(insights.request).toHaveBeenCalledTimes(1);
  expect(prefs.patch).not.toHaveBeenCalled();
});
