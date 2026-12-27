/** @vitest-environment happy-dom */
import type { ReactElement, ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ProductUpdateComposer } from './ProductUpdateComposer';

vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => ({ profile: { id: 'owner' } }) }));
vi.mock('@linearbits/shared/permissions', () => ({ isPlatformOwner: () => true }));
vi.mock('@linearbits/shared/api/client', () => ({ platformFetchStatus: vi.fn() }));

const STARTERS = '/api/admin/engagement/product-updates/starters';
const APP_URL = 'https://academy.example.com';
const launch = {
  id: 'launch-note',
  label: 'Launch note',
  badge: 'Release',
  subject: 'It is out',
  body: `Open ${APP_URL}/learn`,
  bodyTemplate: 'Open {{APP_URL}}/learn',
  sortOrder: 10,
};
const roundup = {
  id: 'team-roundup',
  label: 'Team roundup',
  badge: 'Update',
  subject: 'New: {{feature}}',
  body: `{{feature}} is here.\n${APP_URL}/learn`,
  bodyTemplate: '{{feature}} is here.\n{{APP_URL}}/learn',
  sortOrder: 510,
};

let runtime = createTestRuntime();
const render = (ui: ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={runtime}>
        <ToastProvider>{children}</ToastProvider>
      </RuntimeProvider>
    ),
  });

const calls = (method: string) =>
  vi.mocked(platformFetchStatus).mock.calls.filter(([, init]) => init?.method === method);
const subject = () => screen.getByLabelText<HTMLInputElement>('Subject');
const message = () => screen.getByLabelText<HTMLTextAreaElement>('Message');

async function openComposer() {
  render(<ProductUpdateComposer />);
  await screen.findByText('Eligible recipients');
  fireEvent.click(screen.getByText('Write a product update'));
  await screen.findByRole('button', { name: 'Browse all 2 templates' });
}

beforeEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  vi.mocked(platformFetchStatus)
    .mockReset()
    .mockImplementation(async (url, init) => {
      if (init?.method) return { ok: true, status: 200, data: {} };
      return {
        ok: true,
        status: 200,
        data:
          url === STARTERS
            ? { appUrl: APP_URL, starters: [launch], library: [roundup] }
            : { eligibleRecipients: 4, deliveryAvailable: true, campaigns: [] },
      };
    });
});
afterEach(() => {
  cleanup();
  runtime.dispose();
  runtime = createTestRuntime();
});

describe('product update templates', () => {
  it('fills a template from the gallery, and posts the text that was previewed', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Browse all 2 templates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Team roundup' }));

    const dialog = await screen.findByRole('dialog', { name: 'Team roundup' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use this text' }));
    expect(subject().value).toBe('');
    fireEvent.change(within(dialog).getByLabelText(/^Feature/), {
      target: { value: 'Code replay' },
    });
    expect(within(dialog).getByRole('region', { name: 'Preview' }).textContent).toBe(
      `New: Code replayCode replay is here.\n${APP_URL}/learn`,
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use this text' }));
    expect(subject().value).toBe('New: Code replay');
    expect(message().value).toBe(`Code replay is here.\n${APP_URL}/learn`);

    fireEvent.click(screen.getByLabelText('I reviewed the message and recipient count.'));
    fireEvent.click(screen.getByRole('button', { name: 'Queue product update' }));
    await waitFor(() => expect(calls('POST')).toHaveLength(1));
    expect(JSON.parse(calls('POST')[0]?.[1]?.body as string)).toMatchObject({
      subject: 'New: Code replay',
      body: `Code replay is here.\n${APP_URL}/learn`,
    });
  });

  it('puts back a draft that a template replaced', async () => {
    await openComposer();
    fireEvent.change(subject(), { target: { value: 'My subject' } });
    fireEvent.change(message(), { target: { value: 'My own message' } });
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Campaign templates' })).getByRole('button', {
        name: /Launch note/,
      }),
    );
    expect(message().value).toBe(`Open ${APP_URL}/learn`);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(subject().value).toBe('My subject');
    expect(message().value).toBe('My own message');
  });

  it('puts back the draft after two templates were tried in a row', async () => {
    await openComposer();
    fireEvent.change(message(), { target: { value: 'My own message' } });
    const launch = () =>
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Campaign templates' })).getByRole('button', {
          name: /Launch note/,
        }),
      );
    launch();
    launch();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(message().value).toBe('My own message');

    launch();
    fireEvent.change(message(), { target: { value: 'Changed by hand' } });
    launch();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(message().value).toBe('Changed by hand');
  });

  it('will not queue a message that still has blanks', async () => {
    await openComposer();
    fireEvent.change(subject(), { target: { value: 'New: {{feature}}' } });
    fireEvent.change(message(), { target: { value: 'It starts on [[Start date]].' } });
    fireEvent.click(screen.getByLabelText('I reviewed the message and recipient count.'));
    expect(screen.getByRole('alert').textContent).toContain('Feature, Start date');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Queue product update' }).disabled,
    ).toBe(true);
  });

  it('keeps an own template, and its delete toast with Undo shows in the console', async () => {
    await openComposer();
    fireEvent.change(subject(), { target: { value: 'Office hours' } });
    fireEvent.change(message(), { target: { value: 'Come and ask us anything.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as my template' }));
    const editor = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(editor).getByLabelText(/^Name/), { target: { value: 'Office hours' } });
    fireEvent.click(within(editor).getByRole('button', { name: /^Save/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Browse all 2 templates' }));
    expect(await screen.findByRole('button', { name: 'Office hours' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Office hours' }));
    expect(screen.queryByRole('button', { name: 'Office hours' })).toBeNull();

    const toast = screen.getByText('Deleted “Office hours”').closest<HTMLElement>('.admin-toast')!;
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Office hours' })).toBeTruthy();
  });
});

describe('shared product update templates', () => {
  it('follows the whole label until an ID is typed, and never replaces another template', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'New template' }));
    const label = screen.getByLabelText('Label');
    fireEvent.change(label, { target: { value: 'L' } });
    fireEvent.change(label, { target: { value: 'Launch note' } });
    expect(screen.getByLabelText<HTMLInputElement>('Template ID').value).toBe('launch-note');
    fireEvent.change(screen.getByLabelText('Template subject'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(screen.getByRole('alert').textContent).toContain('A template with this ID exists');
    expect(calls('PUT')).toHaveLength(0);
  });

  it('starts from a ready announcement and stores its text with the tags in it', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'New template' }));
    fireEvent.change(screen.getByLabelText('Start from'), { target: { value: 'team-roundup' } });
    expect(screen.getByRole('region', { name: 'Template preview' }).textContent).toContain(
      `${APP_URL}/learn`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(calls('PUT')).toHaveLength(1));
    expect(calls('PUT')[0]?.[0]).toBe(`${STARTERS}/team-roundup`);
    expect(JSON.parse(calls('PUT')[0]?.[1]?.body as string)).toEqual({
      label: 'Team roundup',
      badge: 'Update',
      subject: 'New: {{feature}}',
      bodyTemplate: '{{feature}} is here.\n{{APP_URL}}/learn',
      sortOrder: 20,
    });
  });

  it('puts back what was typed after two starting points were tried', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'New template' }));
    const text = () => screen.getByLabelText<HTMLInputElement>('Template subject');
    fireEvent.change(text(), { target: { value: 'My subject' } });
    const from = screen.getByLabelText('Start from');
    fireEvent.change(from, { target: { value: 'team-roundup' } });
    expect(text().value).toBe('New: {{feature}}');
    fireEvent.change(from, { target: { value: 'team-roundup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(text().value).toBe('My subject');
  });

  it('can put a deleted shared template back', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Launch note template' }));
    await waitFor(() => expect(calls('DELETE')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(calls('PUT')).toHaveLength(1));
    expect(JSON.parse(calls('PUT')[0]?.[1]?.body as string)).toEqual({
      label: 'Launch note',
      badge: 'Release',
      subject: 'It is out',
      bodyTemplate: 'Open {{APP_URL}}/learn',
      sortOrder: 10,
    });
  });
});
