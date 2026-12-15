// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDefaultSceneStop } from './articleDrafts';
import { ComposerRouteRail } from './ComposerRouteRail';
import { ArticleContractBanner } from './ArticleContractBanner';

afterEach(cleanup);

it('keeps the document index and published stop number when searching a route', () => {
  const jump = vi.fn();
  const add = vi.fn();
  const rooms = [createDefaultSceneStop(1, 'First beat'), createDefaultSceneStop(7, 'Bridge')];
  render(
    <ComposerRouteRail
      scenes={rooms}
      readingMinutes={6}
      coverLead="tya"
      onAddRoom={add}
      onJumpToRoom={jump}
      onHide={vi.fn()}
      hideButtonRef={null}
    />,
  );
  const search = screen.getByRole<HTMLInputElement>('searchbox', {
    name: 'Search the memory route',
  });
  fireEvent.change(search, { target: { value: ' BRIDGE ' } });
  expect(screen.getByText('07')).toBeTruthy();
  expect(screen.queryByText('01')).toBeNull();
  fireEvent.keyDown(search, { key: 'Enter' });
  expect(jump).toHaveBeenCalledWith(1);
  fireEvent.change(search, { target: { value: 'unknown place' } });
  fireEvent.keyDown(search, { key: 'Enter' });
  expect(screen.getByText('No rooms match this search.')).toBeTruthy();
  expect(jump).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Clear route search' }));
  expect(document.activeElement).toBe(search);
  expect(screen.getByText('01')).toBeTruthy();
  expect(add).not.toHaveBeenCalled();
});

it('shows unmet authoring checks and reacts as the editor resolves them', () => {
  const met = { id: 'arc' as const, label: 'Question', detail: 'Complete', ok: true };
  const pending = { id: 'sources' as const, label: 'Sources', detail: 'Add links', ok: false };
  const view = render(<ArticleContractBanner report={{ passed: false, checks: [met, pending] }} />);
  expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Needs work 1' }));
  expect(screen.queryByText('Question')).toBeNull();
  expect(screen.getByText('Add links')).toBeTruthy();
  view.rerender(
    <ArticleContractBanner report={{ passed: true, checks: [met, { ...pending, ok: true }] }} />,
  );
  expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(2);
  expect(screen.getByRole('status').textContent).toContain('All authoring checks');
  fireEvent.click(screen.getByRole('button', { name: 'Needs work 0' }));
  expect(screen.getByText('Question')).toBeTruthy();
});
