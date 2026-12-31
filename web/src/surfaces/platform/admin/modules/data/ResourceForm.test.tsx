/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ResourceForm } from './ResourceForm';
import { createResource, revealField, updateResource, type ResourceMeta } from './resourceApi';

vi.mock('./resourceApi', () => ({
  createResource: vi.fn(),
  revealField: vi.fn(),
  updateResource: vi.fn(),
  rowKey: (meta: ResourceMeta, row: Record<string, unknown>) => String(row[meta.pk] ?? ''),
}));

const editableMeta: ResourceMeta = {
  name: 'widgets',
  label: 'Widgets',
  group: 'System',
  icon: 'Table2',
  pk: 'id',
  pkType: 'uuid',
  fields: [
    { name: 'id', type: 'uuid', editable: false, required: true },
    { name: 'name', type: 'text', editable: true, required: true },
  ],
  searchable: ['name'],
  defaultSort: 'name',
  defaultOrder: 'asc',
  readOnly: false,
  canCreate: true,
  canEdit: true,
  canDelete: true,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ResourceForm read-only tables', () => {
  it('renders values instead of inputs that would silently discard typing', () => {
    const meta: ResourceMeta = {
      ...editableMeta,
      readOnly: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      // The server marks these columns editable, but the table itself is
      // read-only — every write is refused, so no live control may be offered.
      fields: [
        { name: 'id', type: 'uuid', editable: false, required: true },
        { name: 'title', type: 'text', editable: true, required: false },
      ],
    };
    render(
      <ToastProvider>
        <ResourceForm
          meta={meta}
          initial={{ id: 'widget-1', title: 'Launch checklist' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.queryByRole('textbox')).toBeNull();
    const value = screen.getByText('Launch checklist');
    expect(screen.getByText('Title').tagName).toBe('DT');
    expect(value.tagName).toBe('DD');
    expect(value.closest('[style*="repeat(auto-fit"]')).toBeTruthy();
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close.parentElement?.className).toContain('flex-wrap');
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});

describe('ResourceForm edit permission', () => {
  it('opens an existing row read-only when the server says this admin cannot edit it', () => {
    render(
      <ToastProvider>
        <ResourceForm
          meta={{ ...editableMeta, canEdit: false }}
          initial={{ id: 'widget-1', name: 'Before' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Before')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});

describe('ResourceForm primary-key note', () => {
  it('does not label every in-flight field as the primary key while saving', async () => {
    let resolveSave: (value: { ok: false; error: string; status: number }) => void = () => {};
    vi.mocked(updateResource).mockReturnValue(
      new Promise((resolve) => {
        resolveSave = resolve;
      }) as ReturnType<typeof updateResource>,
    );
    render(
      <ToastProvider>
        <ResourceForm
          meta={editableMeta}
          initial={{ id: 'widget-1', name: 'Before' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'After' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateResource).toHaveBeenCalled());
    expect(screen.queryByText('Primary key — cannot be changed after creation')).toBeNull();
    await act(async () => resolveSave({ ok: false, error: 'nope', status: 400 }));
  });
});

describe('ResourceForm semantics', () => {
  it('uses a named native form and submits through its submit event', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'widget-1', name: 'After' },
    });
    render(
      <ToastProvider>
        <ResourceForm
          meta={editableMeta}
          initial={{ id: 'widget-1', name: 'Before' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    const form = screen.getByRole('form', { name: 'Edit widget' });
    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(save.type).toBe('submit');
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'After' } });
    expect(save.disabled).toBe(false);
    fireEvent.submit(form);

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', { name: 'After' }),
    );
  });

  it('routes the save shortcut to the focused resource form', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'record-1', name: 'Saved' },
    });
    const gadgetsMeta = { ...editableMeta, name: 'gadgets', label: 'Gadgets' };
    render(
      <ToastProvider>
        <ResourceForm
          meta={editableMeta}
          initial={{ id: 'widget-1', name: 'Widget' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
        <ResourceForm
          meta={gadgetsMeta}
          initial={{ id: 'gadget-1', name: 'Gadget' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    const inputs = screen.getAllByRole('textbox', { name: 'Name' });
    fireEvent.change(inputs[0]!, { target: { value: 'Widget changed' } });
    fireEvent.change(inputs[1]!, { target: { value: 'Gadget changed' } });
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: 'Save changes' })
          .every((button) => !(button as HTMLButtonElement).disabled),
      ).toBe(true),
    );
    inputs[0]!.focus();
    expect(document.activeElement).toBe(inputs[0]);
    fireEvent.keyDown(inputs[0]!, { key: 's', metaKey: true });

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', {
        name: 'Widget changed',
      }),
    );
    expect(updateResource).not.toHaveBeenCalledWith('gadgets', 'gadget-1', expect.anything());
  });
});

describe('ResourceForm multiline text', () => {
  it('preserves line breaks in semantic long-text fields', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'widget-1', summary: 'First line\nSecond line\nThird line' },
    });
    const meta: ResourceMeta = {
      ...editableMeta,
      fields: [
        { name: 'id', type: 'uuid', editable: false, required: true },
        { name: 'summary', type: 'text', editable: true, required: false },
      ],
    };
    render(
      <ToastProvider>
        <ResourceForm
          meta={meta}
          initial={{ id: 'widget-1', summary: 'First line\nSecond line' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    const summary = screen.getByLabelText('Summary');
    expect(summary.tagName).toBe('TEXTAREA');
    fireEvent.change(summary, { target: { value: 'First line\nSecond line\nThird line' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', {
        summary: 'First line\nSecond line\nThird line',
      }),
    );
  });

  it('clears optional text with an empty string for NOT NULL text columns', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'widget-1', summary: '' },
    });
    const meta: ResourceMeta = {
      ...editableMeta,
      fields: [
        { name: 'id', type: 'uuid', editable: false, required: true },
        { name: 'summary', type: 'text', editable: true, required: false },
      ],
    };
    render(
      <ToastProvider>
        <ResourceForm
          meta={meta}
          initial={{ id: 'widget-1', summary: 'Existing notes' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', { summary: '' }),
    );
  });
});

describe('ResourceForm boolean columns', () => {
  const boolMeta: ResourceMeta = {
    ...editableMeta,
    fields: [
      { name: 'id', type: 'uuid', editable: false, required: true },
      { name: 'name', type: 'text', editable: true, required: true },
      { name: 'active', type: 'bool', editable: true, required: true },
    ],
  };

  it('saves a required boolean unchecked instead of letting the browser demand a tick', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'widget-1', name: 'Example', active: false },
    });
    render(
      <ToastProvider>
        <ResourceForm
          meta={boolMeta}
          initial={{ id: 'widget-1', name: 'Example', active: true }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.hasAttribute('required')).toBe(false);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', { active: false }),
    );
  });
});

describe('ResourceForm enum columns', () => {
  const enumMeta: ResourceMeta = {
    ...editableMeta,
    fields: [
      { name: 'id', type: 'uuid', editable: false, required: true },
      { name: 'name', type: 'text', editable: true, required: true },
      {
        name: 'difficulty',
        type: 'text',
        editable: true,
        required: false,
        enum: ['easy', 'medium', 'hard'],
      },
    ],
  };

  it('shows an unset enum as unset instead of painting the first option', () => {
    render(
      <ToastProvider>
        <ResourceForm
          meta={enumMeta}
          initial={{ id: 'widget-1', name: 'Example', difficulty: null }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    // A NULL column matched no option, so the browser painted "easy" as selected
    // and the dirty-diff then never sent the value the operator believed it saw.
    const noneRadio = screen.getByRole('radio', { name: '(none)' }) as HTMLInputElement;
    expect(noneRadio.checked).toBe(true);
    expect((screen.getByRole('radio', { name: 'easy' }) as HTMLInputElement).checked).toBe(false);
  });

  it('leaves an optional enum unset on create', async () => {
    vi.mocked(createResource).mockResolvedValue({
      ok: true,
      status: 201,
      data: { id: 'widget-1' },
    });
    render(
      <ToastProvider>
        <ResourceForm meta={enumMeta} initial={null} onSaved={vi.fn()} onCancel={vi.fn()} />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // Omitted, not null: `required` is the catalog's notion, not the column's
    // NOT NULL status, so an explicit null defeats a DB default and the insert
    // comes back as an untargeted 500.
    await waitFor(() =>
      expect(createResource).toHaveBeenCalledWith('widgets', { name: 'Example' }),
    );
  });

  it('clears an optional enum to null when its vocabulary has no empty value', async () => {
    vi.mocked(updateResource).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'widget-1', name: 'Example', difficulty: null },
    });
    render(
      <ToastProvider>
        <ResourceForm
          meta={enumMeta}
          initial={{ id: 'widget-1', name: 'Example', difficulty: 'easy' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('radio', { name: '(none)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith('widgets', 'widget-1', { difficulty: null }),
    );
  });

  it('still seeds a required enum on create so it never submits an empty value', () => {
    render(
      <ToastProvider>
        <ResourceForm
          meta={{
            ...enumMeta,
            fields: enumMeta.fields.map((f) =>
              f.name === 'difficulty' ? { ...f, required: true } : f,
            ),
          }}
          initial={null}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    expect((screen.getByRole('radio', { name: 'easy' }) as HTMLInputElement).checked).toBe(true);
  });
});

describe('ResourceForm request recovery', () => {
  it('recovers from a rejected create mutation', async () => {
    vi.mocked(createResource).mockRejectedValue(new Error('save offline'));
    const onSaved = vi.fn();
    const onDirtyChange = vi.fn();
    render(
      <ToastProvider>
        <ResourceForm
          meta={editableMeta}
          initial={null}
          onSaved={onSaved}
          onCancel={vi.fn()}
          onDirtyChange={onDirtyChange}
        />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Example' } });
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect((await screen.findAllByText('save offline')).length).toBeGreaterThan(0);
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    expect(onSaved).not.toHaveBeenCalled();
    expect(updateResource).not.toHaveBeenCalled();
  });

  it('recovers from a rejected sensitive-field reveal', async () => {
    vi.mocked(revealField).mockRejectedValue(new Error('reveal offline'));
    const meta: ResourceMeta = {
      ...editableMeta,
      readOnly: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      fields: [
        { name: 'id', type: 'uuid', editable: false, required: true },
        { name: 'token', type: 'text', editable: false, required: false, sensitive: true },
      ],
    };
    render(
      <ToastProvider>
        <ResourceForm
          meta={meta}
          initial={{ id: 'widget-1', token: 'masked' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'reveal' }));

    expect((await screen.findAllByText('reveal offline')).length).toBeGreaterThan(0);
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'reveal' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
  });

  it('names one record in the saved toast with the real singular', async () => {
    // "Canvases".replace(/s$/) toasted "Canvase saved" for every edit.
    vi.mocked(updateResource).mockResolvedValue({ ok: true, status: 200, data: { id: 'c-1' } });
    render(
      <ToastProvider>
        <ResourceForm
          meta={{ ...editableMeta, label: 'Canvases' }}
          initial={{ id: 'c-1', name: 'Old' }}
          onSaved={vi.fn()}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Canvas saved')).toBeTruthy();
    expect(screen.queryByText('Canvase saved')).toBeNull();
  });
});
