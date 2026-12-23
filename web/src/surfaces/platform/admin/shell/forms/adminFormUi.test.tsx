/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import {
  ActionBar,
  dirtyAdminPanelKinds,
  ErrorRetry,
  Field,
  hasAdminUnsavedChanges,
  LoadingLine,
  Pager,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from './adminFormUi';

function ShortcutHarness({
  dirty = false,
  onSave,
  panelKind,
  label = 'Name',
}: {
  dirty?: boolean;
  onSave: () => void;
  panelKind?: string;
  label?: string;
}) {
  const saveScope = useAdminSaveShortcut(onSave, true);
  useUnsavedChangesWarning(dirty, panelKind);
  return (
    <div ref={saveScope}>
      <Field label={label} required hint="Shown to customers">
        <input aria-label={label} />
      </Field>
    </div>
  );
}

describe('admin form primitives', () => {
  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('exposes required context and handles the global save shortcut', () => {
    const onSave = vi.fn();
    render(<ShortcutHarness onSave={onSave} />);

    const input = screen.getByRole('textbox', { name: 'Name' });
    const descriptionId = input.getAttribute('aria-describedby');
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(descriptionId!)?.textContent).toBe('Shown to customers');
    expect(input.getAttribute('aria-required')).toBe('true');
    expect((input as HTMLInputElement).required).toBe(true);
    fireEvent.keyDown(window, { key: 'S', metaKey: true });
    expect(onSave).toHaveBeenCalledOnce();
  });

  // An implicit label names the control with its whole text content, so a hint
  // or error inside it became part of the name and was then read out again as
  // the description.
  it('keeps the hint and error out of the control name', () => {
    render(
      <Field label="Home hero page slug" error="No published page with slug 'x'">
        <input />
      </Field>,
    );

    const input = screen.getByRole('textbox', { name: 'Home hero page slug' });
    const descriptionId = input.getAttribute('aria-describedby')!;
    const description = document.getElementById(descriptionId)!;
    expect(description.textContent).toBe("No published page with slug 'x'");
    expect(input.closest('label')?.contains(description)).toBe(false);
  });

  it('blocks unload only while a form is dirty', () => {
    const onSave = vi.fn();
    const view = render(<ShortcutHarness dirty onSave={onSave} />);
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    view.rerender(<ShortcutHarness dirty={false} onSave={onSave} />);
    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  // Two dirty forms can live in one console; a per-caller window listener meant
  // one ⌘S committed both, including the panel nobody was looking at.
  it('falls back to the most recently enabled form when focus is outside every one', () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        <ShortcutHarness onSave={first} />
        <ShortcutHarness onSave={second} />
      </>,
    );

    fireEvent.keyDown(window, { key: 's', metaKey: true });

    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  // Most-recently-dirtied is not the same as focused: after typing in the picker
  // and clicking back into the editor, ⌘S still committed the picker.
  it('sends the save shortcut to the form holding focus, not the newest one', () => {
    const editor = vi.fn();
    const picker = vi.fn();
    render(
      <>
        <ShortcutHarness label="Editor" onSave={editor} />
        <ShortcutHarness label="Picker" onSave={picker} />
      </>,
    );

    screen.getByRole('textbox', { name: 'Editor' }).focus();
    fireEvent.keyDown(window, { key: 's', metaKey: true });

    expect(editor).toHaveBeenCalledOnce();
    expect(picker).not.toHaveBeenCalled();
  });

  // Three modules had hand-rolled the same pill next to their own action row,
  // and each one drove Save off `saving` alone — so a pristine form offered a
  // Save that wrote the record back unchanged.
  it('shows the unsaved pill and gates Save on the dirty flag', () => {
    const onSave = vi.fn();
    const bar = (dirty?: boolean) => (
      <ActionBar
        saving={false}
        archived={false}
        {...(dirty === undefined ? {} : { dirty })}
        onSave={onSave}
        onArchive={vi.fn()}
      />
    );
    const view = render(bar(false));

    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(bar(true));
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledOnce();

    // A caller that tracks no draft state keeps the pre-prop behaviour.
    view.rerender(bar(undefined));
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('keeps every action disabled while a save is in flight', () => {
    render(
      <ActionBar
        saving
        archived={false}
        dirty
        onSave={vi.fn()}
        onArchive={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    for (const name of ['Save', 'Archive', 'Delete']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  // The layout confirm asks about the panel it is about to unmount, so an
  // owner has to say which channel it belongs to.
  it('tracks dirty owners by panel kind, and module-level owners by neither', () => {
    const onSave = vi.fn();
    const panel = render(<ShortcutHarness dirty panelKind="studio" onSave={onSave} />);
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
    expect(dirtyAdminPanelKinds(testRuntime, ['studio', 'freeset'])).toEqual(['studio']);
    panel.unmount();

    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
    render(<ShortcutHarness dirty onSave={onSave} />);
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
    expect(dirtyAdminPanelKinds(testRuntime, ['studio', 'freeset'])).toEqual([]);
  });
});

describe('Pager', () => {
  it('disables the edges from the page math and holds both while disabled', () => {
    const onPage = vi.fn();
    const prev = () => screen.getByRole('button', { name: 'Prev' }) as HTMLButtonElement;
    const next = () => screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    const { rerender } = render(<Pager page={0} pageSize={50} total={0} onPage={onPage} />);
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(true);

    rerender(<Pager page={0} pageSize={50} total={51} onPage={onPage} />);
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(false);
    fireEvent.click(next());
    expect(onPage).toHaveBeenLastCalledWith(1);

    rerender(<Pager page={1} pageSize={50} total={51} onPage={onPage} />);
    expect(next().disabled).toBe(true);
    fireEvent.click(prev());
    expect(onPage).toHaveBeenLastCalledWith(0);

    rerender(<Pager page={1} pageSize={50} total={100} onPage={onPage} />);
    expect(next().disabled).toBe(true);
    rerender(<Pager page={0} pageSize={50} total={100} onPage={onPage} />);
    expect(next().disabled).toBe(false);

    rerender(<Pager page={0} pageSize={50} total={100} onPage={onPage} disabled />);
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(true);
  });

  it('names icon-only buttons and keeps children between them', () => {
    render(
      <Pager
        page={0}
        pageSize={10}
        total={30}
        onPage={() => {}}
        previous={<span aria-hidden="true">«</span>}
        next={<span aria-hidden="true">»</span>}
        previousName="Previous page"
        nextName="Next page"
      >
        <span>1 / 3</span>
      </Pager>,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Previous page',
      'Next page',
    ]);
    expect(buttons[0]!.nextElementSibling?.textContent).toBe('1 / 3');
  });
});

describe('LoadingLine and ErrorRetry', () => {
  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('announces what is loading, as a div or a paragraph', () => {
    const { rerender } = render(<LoadingLine>Loading reports…</LoadingLine>);
    expect(screen.getByRole('status').tagName).toBe('DIV');
    expect(screen.getByRole('status').textContent).toBe(' Loading reports…');

    rerender(<LoadingLine as="p">Loading courses…</LoadingLine>);
    expect(screen.getByRole('status').tagName).toBe('P');
  });

  it('shows the failure and retries in both layouts', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorRetry message="Config unavailable" onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toBe('Config unavailable Retry');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ErrorRetry layout="banner" message="Patterns unavailable" onRetry={onRetry} />);
    expect(screen.getByRole('alert').className).toContain(
      'bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)]',
    );
    expect(screen.getByText('Patterns unavailable').tagName).toBe('SPAN');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(2);
  });
});
