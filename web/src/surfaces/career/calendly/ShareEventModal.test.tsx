/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { ShareEventModal } from './ShareEventModal';
import type { CalendlyEventType } from '@/platform';
import { INVITE_LIBRARY, INVITE_VARIABLES } from './share/inviteTemplates';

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

const own = (body: string) =>
  templateLibrary('learn', INVITE_LIBRARY).save({
    title: 'My message',
    payload: { subject: '', body },
    variables: INVITE_VARIABLES,
  });
const openInvite = async (template?: string) => {
  fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Choose another message' }));
  if (template) fireEvent.click(screen.getByRole('button', { name: template }));
  else fireEvent.click(screen.getByRole('button', { name: 'Back to the message' }));
};
const message = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' });
const prefill = (name: string, email: string) => {
  fireEvent.click(screen.getByRole('tab', { name: /Direct link/ }));
  const add = screen.queryByRole('button', { name: /Add prefill info/ });
  if (add) fireEvent.click(add);
  fireEvent.change(screen.getByLabelText('Guest name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Guest email'), { target: { value: email } });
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

  it('never sends a blank: the greeting reads without a name, and the rest is asked for', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    own('Hi {{guest}},\nplease answer by {{reply_by}}: {{link}}');
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);
    await openInvite('My message');
    const day = screen.getByLabelText<HTMLInputElement>(/Pick a time by/, { selector: 'input' });
    fireEvent.change(day, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('“Pick a time by”');
    expect(document.activeElement).toBe(day);

    // The same blank in edited wording is refused too.
    fireEvent.click(screen.getByRole('button', { name: 'Edit wording' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('[[Pick a time by]]');
    fireEvent.change(message(), {
      target: { value: message().value.replace('[[Pick a time by]]', 'Friday') },
    });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(write.mock.calls[0]![0]).toMatch(/^Hi,\nplease answer by Friday: \S+token-xyz/);
    vi.unstubAllGlobals();
  });

  it('keeps edited wording while another tab is open, with the link of the current guest', async () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);
    prefill('Sara Haddad', 'sara@example.com');
    await openInvite();
    fireEvent.click(screen.getByRole('button', { name: 'Edit wording' }));
    fireEvent.change(message(), { target: { value: `${message().value}\nMy own words.` } });
    expect(message().value).toContain('sara%40example.com');

    prefill('Lina Aziz', 'lina@example.com');
    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    expect(message().value).toContain('My own words.');
    expect(message().value).toContain('token-xyz?name=Lina+Aziz&email=lina%40example.com');
    expect(message().value).not.toContain('sara%40example.com');
  });

  it('saves edited wording as a template without the guest in it', async () => {
    render(<ShareEventModal open eventType={mockEt} onClose={vi.fn()} />);
    prefill('Sara Haddad', 'sara@example.com');
    await openInvite();
    fireEvent.click(screen.getByRole('button', { name: 'Edit wording' }));
    fireEvent.change(message(), {
      target: { value: `${message().value}\nI wrote to sara@example.com.` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = screen.getByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Warm invite' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save/ }));
    await waitFor(() =>
      expect(templateLibrary('learn', INVITE_LIBRARY).getState().items).toHaveLength(1),
    );
    const [saved] = templateLibrary('learn', INVITE_LIBRARY).getState().items;
    expect(saved?.payload).toMatchObject({ body: expect.stringContaining('\n{{link}}') });
    expect(JSON.stringify(saved?.payload)).not.toMatch(/sara|haddad|token-xyz/i);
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
