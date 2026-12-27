/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listFeedbackSavedReplies,
  markFeedbackSavedReplyUsed,
  saveFeedbackSavedReply,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import type { AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { SavedReplyPicker } from './SavedReplies';

vi.mock('@linearbits/shared/feedback/adminFeedbackApi', () => ({
  deleteFeedbackSavedReply: vi.fn(),
  listFeedbackSavedReplies: vi.fn(),
  markFeedbackSavedReplyUsed: vi.fn(),
  saveFeedbackSavedReply: vi.fn(),
}));

const record = { profileName: 'Ada Lovelace', reference: 'FB-7K2QMX' } as AdminFeedbackRecord;
const onInsert = vi.fn();

function openPicker(rows: { id: string; title: string; body: string }[] = []) {
  vi.mocked(listFeedbackSavedReplies).mockResolvedValue({
    ok: true,
    status: 200,
    data: { rows: rows.map((row) => ({ ...row, useCount: 0, updatedAt: '2026-12-01T00:00:00Z' })) },
  });
  render(
    <ToastProvider>
      <SavedReplyPicker record={record} disabled={false} canManage onInsert={onInsert} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Saved replies' }));
}

beforeEach(() => {
  onInsert.mockReset();
  vi.mocked(markFeedbackSavedReplyUsed).mockReset();
  vi.mocked(saveFeedbackSavedReply).mockReset();
});
afterEach(cleanup);

describe('SavedReplyPicker', () => {
  it('inserts a ready reply at once when the report fills it', async () => {
    openPicker();
    expect(await screen.findByText('No saved replies yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Closing a quiet report/ }));
    expect(onInsert).toHaveBeenCalledTimes(1);
    const text = onInsert.mock.calls[0]?.[0] as string;
    expect(text).toContain('Hi Ada,');
    expect(text).toContain('closing FB-7K2QMX for now');
    expect(markFeedbackSavedReplyUsed).not.toHaveBeenCalled();
  });

  it('asks for what the report cannot say, and counts the use on insert', async () => {
    openPicker([
      { id: 'sr-1', title: 'Fixed in', body: 'Hi {{name}}, {{reference}} ships in {{version}}.' },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: /^Fixed in/ }));
    expect(onInsert).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog', { name: 'Fixed in' });
    expect(within(dialog).getByRole('status').textContent).toContain('1 blank left');
    expect(markFeedbackSavedReplyUsed).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/^Version/), { target: { value: '2.4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Insert reply' }));
    expect(onInsert).toHaveBeenCalledWith('Hi Ada, FB-7K2QMX ships in 2.4.');
    expect(markFeedbackSavedReplyUsed).toHaveBeenCalledWith('sr-1');
  });

  it('asks before Cancel or Escape drops an answer', async () => {
    openPicker([{ id: 'sr-1', title: 'Fixed in', body: '{{reference}} ships in {{version}}.' }]);
    fireEvent.click(await screen.findByRole('button', { name: /^Fixed in/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Fixed in' });
    const version = within(dialog).getByLabelText<HTMLInputElement>(/^Version/);
    fireEvent.change(version, { target: { value: '2.4' } });
    fireEvent.keyDown(version, { key: 'Escape' });
    expect(within(dialog).getByText(/Your answers will be lost/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(version.value).toBe('2.4');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard answers' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Fixed in' })).toBeNull());
    expect(onInsert).not.toHaveBeenCalled();
  });

  it('leaves an unfilled blank as it was written', async () => {
    openPicker([{ id: 'sr-1', title: 'Shell', body: 'Run `[[ -f app.log ]]`, {{name}}.' }]);
    fireEvent.click(await screen.findByRole('button', { name: /^Shell/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Shell' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Insert reply' }));
    expect(onInsert).toHaveBeenCalledWith('Run `[[ -f app.log ]]`, Ada.');
  });

  it('starts a team reply from a ready one, and can put back what was typed', async () => {
    vi.mocked(saveFeedbackSavedReply).mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        id: 'sr-9',
        title: 'Ask for details',
        body: 'x',
        useCount: 0,
        updatedAt: '2026-12-01T00:00:00Z',
      },
    });
    openPicker();
    fireEvent.click(await screen.findByRole('button', { name: /Manage/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Saved replies' });
    const body = within(dialog).getByLabelText<HTMLTextAreaElement>('Body');
    fireEvent.change(body, { target: { value: 'My own words' } });
    const start = within(dialog).getByLabelText('Start from a ready reply');
    fireEvent.change(start, { target: { value: 'ready-more-details' } });
    expect(body.value).toContain('To find the cause of {{reference}}');
    expect(
      within(dialog).getByRole('region', { name: 'Preview for FB-7K2QMX' }).textContent,
    ).toContain('To find the cause of FB-7K2QMX');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }));
    expect(body.value).toBe('My own words');

    // Trying two ready replies in a row keeps the way back to one's own words.
    fireEvent.change(start, { target: { value: 'ready-more-details' } });
    fireEvent.change(start, { target: { value: 'ready-closing-quiet' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }));
    expect(body.value).toBe('My own words');

    // Words changed since are someone's own again.
    fireEvent.change(start, { target: { value: 'ready-more-details' } });
    fireEvent.change(body, { target: { value: 'Changed by hand' } });
    fireEvent.change(start, { target: { value: 'ready-closing-quiet' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }));
    expect(body.value).toBe('Changed by hand');

    fireEvent.change(start, { target: { value: 'ready-more-details' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add reply' }));
    await waitFor(() =>
      expect(saveFeedbackSavedReply).toHaveBeenCalledWith({
        title: 'Ask for details',
        body: expect.stringContaining('Hi {{name}},') as string,
      }),
    );
  });
});
