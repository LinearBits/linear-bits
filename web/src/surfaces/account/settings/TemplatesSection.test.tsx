/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useState, type ReactNode } from 'react';
import { ToastContext, type ToastAction, type ToastApi } from '@linearbits/shared/ui/toast';
import { templateLibrary } from '@/lib/templates';
import { resetTemplateLibrariesForTests } from '@/lib/templates/templateLibrary';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { TemplatesSection } from './TemplatesSection';

vi.mock('@/lib/utils/downloadBlob', () => ({ downloadBlob: vi.fn() }));

function ToastHost({ children }: { readonly children: ReactNode }) {
  const [last, setLast] = useState<ToastAction | null>(null);
  const api = useMemo(
    () =>
      ({
        push: (_message: string, _tone?: string, action?: ToastAction) => setLast(action ?? null),
      }) as unknown as ToastApi,
    [],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      {last ? (
        <button tabIndex={0} type="button" onClick={last.onClick}>
          {last.label}
        </button>
      ) : null}
    </ToastContext.Provider>
  );
}

const show = () =>
  render(
    <ToastHost>
      <TemplatesSection />
    </ToastHost>,
  );
const upload = (text: string) =>
  fireEvent.change(screen.getByLabelText('Template file'), {
    target: { files: [new File([text], 'x.json', { type: 'application/json' })] },
  });

beforeEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  vi.mocked(downloadBlob).mockClear();
});
afterEach(cleanup);

describe('your templates', () => {
  it('says where templates come from when there are none', async () => {
    show();
    expect(await screen.findByText('No templates of your own yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Download all' })).toBeNull();
  });

  it('lists every app’s templates by place, and renames and deletes them', async () => {
    templateLibrary('jobs', 'writing').save({ title: 'Warm hello', payload: 'Hi' });
    templateLibrary('erp', 'entity:SalesOrder').save({ title: 'Weekly box', payload: { a: 1 } });
    resetTemplateLibrariesForTests();
    show();
    expect(await screen.findByText('ERP · Sales order')).toBeTruthy();
    expect(screen.getByText('Jobs · Writing')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Rename Weekly box' }));
    fireEvent.change(screen.getByLabelText('Template name'), { target: { value: 'Friday box' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Friday box')).toBeTruthy();
    expect(templateLibrary('erp', 'entity:SalesOrder').getState().items[0]?.payload).toEqual({
      a: 1,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday box' }));
    await waitFor(() => expect(screen.queryByText('Friday box')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Friday box')).toBeTruthy();
  });

  it('downloads a file that another account can add', async () => {
    templateLibrary('jobs', 'writing').save({
      title: 'Warm hello',
      payload: { body: 'Hi {{name}}' },
      variables: [{ key: 'name', label: 'Name', placeholder: 'Sam' }],
    });
    const first = show();
    fireEvent.click(await screen.findByRole('button', { name: 'Download all' }));
    const blob = vi.mocked(downloadBlob).mock.calls[0]?.[1];
    const file = await blob!.text();
    expect(file).not.toContain('my-');
    first.unmount();

    localStorage.clear();
    resetTemplateLibrariesForTests();
    show();
    await screen.findByText('No templates of your own yet');
    upload(file);
    const row = await screen.findByText('Warm hello');
    expect(within(row.closest('ul')!).getAllByRole('listitem')).toHaveLength(1);
    expect(templateLibrary('jobs', 'writing').getState().items[0]).toMatchObject({
      payload: { body: 'Hi {{name}}' },
      variables: [{ key: 'name', label: 'Name', placeholder: 'Sam' }],
    });
  });

  it('keeps the search box while it holds words, however few templates are left', async () => {
    const library = templateLibrary('jobs', 'writing');
    for (const title of ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Offer'])
      library.save({ title, payload: 1 });
    show();
    const search = await screen.findByLabelText<HTMLInputElement>('Search your templates');
    fireEvent.change(search, { target: { value: 'offer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Offer' }));
    expect(await screen.findByText(/No template matches/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search your templates'), { target: { value: '' } });
    expect(screen.getByText('Aa')).toBeTruthy();
    expect(screen.queryByLabelText('Search your templates')).toBeNull();
  });

  it('adds what it can from a file and says what it left out', async () => {
    const jobs = templateLibrary('jobs', 'writing');
    for (let n = 0; n < 59; n += 1) jobs.save({ title: `N${n}`, payload: 1 });
    show();
    await screen.findByText('N0');
    const one = (surface: string, title: string) => ({ app: 'jobs', surface, title, payload: 1 });
    upload(
      JSON.stringify({
        format: 'linearbits-templates',
        version: 1,
        templates: [
          one('writing', 'Last place'),
          one('writing', 'No room'),
          one('polls', 'Elsewhere'),
          'junk',
        ],
      }),
    );
    expect(await screen.findByText('Elsewhere')).toBeTruthy();
    expect(screen.getByText('Last place')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(
      'Could not add 1 template. “No room”: You have 60 templates here, which is the most. Delete one to add another. Left out 1 template this page could not read.',
    );
  });

  it.each([
    ['plain text', 'hello', /not a template file/],
    ['another JSON file', '{"a":1}', /not a template file/],
    ['a newer file', '{"format":"linearbits-templates","version":9,"templates":[]}', /newer/],
    [
      'unknown places',
      '{"format":"linearbits-templates","version":1,"templates":[{"app":"toString","surface":"x","title":"A","payload":1},{"app":"jobs","surface":"../x","title":"A","payload":1}]}',
      /no templates/,
    ],
  ])('refuses %s', async (_, text, message) => {
    show();
    await screen.findByText('No templates of your own yet');
    upload(text);
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(localStorage.length).toBe(0);
  });
});
