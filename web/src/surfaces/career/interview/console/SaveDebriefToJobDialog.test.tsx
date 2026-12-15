/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@/platform/api/interviewDebriefSyncApi', () => ({
  listActiveJobApplicationsForDebrief: mocks.list,
  saveInterviewDebriefToApplication: mocks.save,
}));
vi.mock('./overlays', () => ({
  ConsoleDialog: ({
    open,
    children,
    footer,
  }: {
    open: boolean;
    children: ReactNode;
    footer: ReactNode;
  }) =>
    open ? (
      <div role="dialog">
        {children}
        {footer}
      </div>
    ) : null,
}));

import { SaveDebriefToJobDialog } from './SaveDebriefToJobDialog';

const app = (id: string) => ({
  id,
  jobCompany: `Co ${id}`,
  jobTitle: 'Engineer',
  status: 'applied',
});

describe('SaveDebriefToJobDialog', () => {
  beforeEach(() => {
    mocks.list.mockResolvedValue({ ok: true, status: 200, data: [app('a'), app('b')] });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: { note: { id: 'n' } } });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('keeps typed notes when the summary behind the default changes while open', async () => {
    const view = render(
      <SaveDebriefToJobDialog open onClose={() => {}} defaultFeedback="Score: 3" />,
    );
    const notes = await screen.findByPlaceholderText(/Key rubric takeaways/);
    fireEvent.change(notes, { target: { value: 'My own takeaways' } });
    view.rerender(<SaveDebriefToJobDialog open onClose={() => {}} defaultFeedback="Score: 4" />);
    expect(screen.getByPlaceholderText(/Key rubric takeaways/)).toHaveProperty(
      'value',
      'My own takeaways',
    );
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });

  it('drops a picked application that is no longer listed on reopen', async () => {
    const view = render(<SaveDebriefToJobDialog open onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText('Target job application'), {
      target: { value: 'b' },
    });
    view.rerender(<SaveDebriefToJobDialog open={false} onClose={() => {}} />);
    mocks.list.mockResolvedValue({ ok: true, status: 200, data: [app('a')] });
    view.rerender(<SaveDebriefToJobDialog open onClose={() => {}} />);
    await waitFor(() =>
      expect(screen.getByLabelText('Target job application')).toHaveProperty('value', 'a'),
    );
    fireEvent.click(screen.getByRole('button', { name: /Save debrief/ }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0]![0]).toBe('a');
  });
});
