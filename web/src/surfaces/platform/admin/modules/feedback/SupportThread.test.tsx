/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { SupportThread } from './SupportThread';
import { replyToAdminFeedback } from './supportThreadApi';

vi.mock('./supportThreadApi', () => ({
  getAdminFeedback: vi.fn(),
  replyToAdminFeedback: vi.fn(),
}));
vi.mock('@admin/shell/useAdminPermission', () => ({ useAdminModulePermission: () => true }));

const record = {
  id: 'ticket-1',
  reference: 'FB-1',
  profileId: 'ada',
  profileEmail: 'ada@example.com',
  replies: [],
} as unknown as AdminFeedbackRecord;

const composer = () => screen.getByLabelText<HTMLTextAreaElement>('Reply to the reporter');
const sendButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Send reply' });
const write = (value: string) => {
  fireEvent.change(composer(), { target: { value } });
  fireEvent.keyDown(composer(), { key: 'Enter', metaKey: true });
};

beforeEach(() => {
  vi.mocked(replyToAdminFeedback).mockReset();
  vi.mocked(replyToAdminFeedback).mockResolvedValue({
    ok: true,
    status: 201,
    data: { id: 'r', authorRole: 'operator', body: 'x', createdAt: '2026-12-01', emailSent: true },
  } as unknown as Awaited<ReturnType<typeof replyToAdminFeedback>>);
  render(
    <ToastProvider>
      <SupportThread record={record} />
    </ToastProvider>,
  );
});
afterEach(cleanup);

describe('a reply with a blank', () => {
  it.each([
    ['We sent your refund of {{amount}}.', 'Amount and currency'],
    ['Until it is ready: {{ workaround }}', 'What to do for now'],
    ['It ships in {{version}}.', '{{version}}'],
    ['See you on [[some day]].', '[[some day]]'],
  ])('is not sent: %s', (text, name) => {
    write(text);
    expect(screen.getByText(new RegExp('^Fill in or remove')).textContent).toContain(`“${name}”`);
    expect(sendButton().disabled).toBe(true);
    expect(replyToAdminFeedback).not.toHaveBeenCalled();
  });

  it('may hold code between backticks', async () => {
    const text = 'Run `if [[ -f app.log ]]` and paste `{{ user.id }}`.';
    write(text);
    await waitFor(() => expect(replyToAdminFeedback).toHaveBeenCalledWith('ticket-1', text));
  });

  it('may hold single braces and brackets', async () => {
    const text = 'Use a[i][j] and {"a": {"b": 1}}.';
    write(text);
    await waitFor(() => expect(replyToAdminFeedback).toHaveBeenCalledWith('ticket-1', text));
  });
});
