/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { ShareEventModal } from './ShareEventModal';
import type { CalendlyEventType } from '@/platform';

const mockEt: CalendlyEventType = {
  id: 'et-1',
  ownerProfileId: 'owner-1',
  publicToken: 'token-xyz',
  linkEnabled: true,
  status: 'active',
  title: 'DSA Tech Screen',
  description: 'Test description',
  durationMinutes: 45,
  bufferBeforeMin: 10,
  bufferAfterMin: 15,
  minNoticeMin: 240,
  maxAdvanceDays: 30,
  timezone: 'UTC',
  location: '',
  color: '#3b82f6',
  kind: 'interview',
  jobId: '',
  applicationId: '',
  jobTitle: '',
  jobCompany: '',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('ShareEventModal', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTemplateLibrariesForTests();
  });

  it('renders direct booking link and preview button', () => {
    const onClose = vi.fn();
    render(<ShareEventModal open eventType={mockEt} onClose={onClose} />);

    expect(screen.getByText('Share DSA Tech Screen')).toBeTruthy();
    expect(screen.getByDisplayValue(/\/book\/token-xyz/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copy link/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open preview/ })).toBeTruthy();
  });

  it('switches to embed tab and shows iframe snippet', () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: /Website embed/ }));
    expect(screen.getByText(/<iframe/)).toBeTruthy();
    expect(screen.getAllByText(/Book DSA Tech Screen/).length).toBeGreaterThanOrEqual(1);
  });

  it('escapes the event title inside the embed snippets', () => {
    render(
      <ShareEventModal
        open
        eventType={{ ...mockEt, title: 'Coffee "chat" <live>' }}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Website embed/ }));
    expect(
      screen.getByText(/title="Book Coffee &quot;chat&quot; &lt;live&gt;"/, { exact: false }),
    ).toBeTruthy();
    expect(screen.queryByText(/title="Book Coffee "chat"/)).toBeNull();
  });

  it('switches to QR code tab and displays QR code with download action', () => {
    // Mock URL.createObjectURL and revokeObjectURL for happy-dom
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-svg-url');
    URL.revokeObjectURL = vi.fn();

    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: /QR Code/ }));
    expect(screen.getByLabelText('Booking QR code')).toBeTruthy();
    expect(screen.getByText('Scan with phone camera to book')).toBeTruthy();

    const downloadBtn = screen.getByRole('button', { name: /Download QR \(SVG\)/ });
    expect(downloadBtn).toBeTruthy();
    fireEvent.click(downloadBtn);
    expect(URL.createObjectURL).toHaveBeenCalled();

    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it('copies an invite that already knows the event, and never one with a blank', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    render(<ShareEventModal open eventType={{ ...mockEt, kind: 'meeting' }} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    const preview = await screen.findByRole('region', { name: 'Message preview' });
    expect(preview.textContent).toContain('our 45-minute DSA Tech Screen');
    expect(preview.textContent).toContain('/book/token-xyz');

    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(screen.getByText('Add your name')).toBeTruthy();
    expect(write).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Omar' } });
    fireEvent.change(screen.getByLabelText(/first name/), { target: { value: 'Sara Haddad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    const [text] = write.mock.calls[0]!;
    expect(text).toMatch(/^Hi Sara,/);
    expect(text).toMatch(/Omar$/);
    vi.unstubAllGlobals();
  });

  it('switches message, keeps the answers, and gives back edited wording', async () => {
    const push = vi.fn();
    render(
      <ToastContext.Provider value={{ push }}>
        <ShareEventModal open eventType={mockEt} onClose={vi.fn()} />
      </ToastContext.Provider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    // An interview opens on the candidate message.
    expect(await screen.findByRole('heading', { name: 'Invite to an interview' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Omar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit wording' }));
    const body = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' });
    fireEvent.change(body, { target: { value: 'My own words' } });

    fireEvent.click(screen.getByRole('button', { name: 'Choose another message' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text message' }));
    const preview = screen.getByRole('region', { name: 'Message preview' });
    expect(preview.textContent).toContain('this is Omar.');
    expect(screen.queryByRole('button', { name: 'Open in mail app' })).toBeNull();

    act(() => push.mock.calls[0]![2].onClick());
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' }).value).toBe(
      'My own words',
    );
  });

  it('allows prefilling guest information to customize booking link', () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Add prefill info/ }));
    const nameInput = screen.getByPlaceholderText('Alex Chen');
    const emailInput = screen.getByPlaceholderText('alex@example.com');

    fireEvent.change(nameInput, { target: { value: 'Jane Doe' } });
    fireEvent.change(emailInput, { target: { value: 'jane@example.com' } });

    expect(screen.getByDisplayValue(/name=Jane\+Doe/)).toBeTruthy();
    expect(screen.getByDisplayValue(/email=jane%40example\.com/)).toBeTruthy();
  });

  it('closes on escape key and on Done button', () => {
    const onClose = vi.fn();
    render(<ShareEventModal open eventType={mockEt} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
