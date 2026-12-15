/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

  it('switches to email tab and provides ready-to-send template', () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    expect(screen.getByText('Ready-to-Send Email Template')).toBeTruthy();
    expect(screen.getByText(/45-minute DSA Tech Screen session/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copy message/ })).toBeTruthy();
  });

  it('allows prefilling guest information to customize booking link', () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Add prefill info/ }));
    expect(screen.getByText('Prefill Guest Information')).toBeTruthy();

    const nameInput = screen.getByPlaceholderText('e.g. Alex Chen');
    const emailInput = screen.getByPlaceholderText('e.g. alex@example.com');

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
