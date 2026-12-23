/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EnlargeToggle, Enlargeable } from './Enlargeable';

afterEach(() => {
  cleanup();
  document.getElementById('root')?.remove();
});

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button tabIndex={0} type="button" onClick={() => setCount((c) => c + 1)}>
      count {count}
    </button>
  );
}

function renderInRoot(ui: React.ReactElement) {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  return render(ui, { container: root });
}

describe('Enlargeable', () => {
  it('moves the content into a modal dialog and back', () => {
    renderInRoot(
      <Enlargeable label="Sample code">
        {({ enlarged }) => (
          <section data-testid="content" data-enlarged={enlarged}>
            <EnlargeToggle />
          </section>
        )}
      </Enlargeable>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));

    const dialog = screen.getByRole('dialog', { name: 'Sample code' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.querySelector('[data-testid="content"]')?.getAttribute('data-enlarged')).toBe(
      'true',
    );
    // One copy of the content at a time; the page keeps a placeholder.
    expect(screen.getAllByTestId('content')).toHaveLength(1);
    expect(
      screen.getByRole('note', { name: /sample code is open in a larger view/i }),
    ).toBeTruthy();
    expect(document.getElementById('root')?.hasAttribute('inert')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Exit enlarged view' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('content').getAttribute('data-enlarged')).toBe('false');
    expect(document.getElementById('root')?.hasAttribute('inert')).toBe(false);
  });

  it('closes on Escape and returns focus to the inline toggle', async () => {
    renderInRoot(
      <Enlargeable label="Sample code">
        {() => (
          <div>
            <EnlargeToggle />
          </div>
        )}
      </Enlargeable>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Enlarge' })),
    );
  });

  it('restores from the placeholder and from a scrim press', () => {
    renderInRoot(<Enlargeable label="Notes">{() => <EnlargeToggle />}</Enlargeable>);

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    const scrim = screen.getByRole('dialog').parentElement!;
    fireEvent.pointerDown(scrim);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('remounts content that changes homes, so state belongs above it', () => {
    renderInRoot(
      <Enlargeable label="Counter">
        {() => (
          <div>
            <Counter />
            <EnlargeToggle />
          </div>
        )}
      </Enlargeable>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'count 0' }));
    expect(screen.getByRole('button', { name: 'count 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    expect(screen.getByRole('button', { name: 'count 0' })).toBeTruthy();
  });

  it('carries the host scope’s custom properties into the dialog', () => {
    renderInRoot(<Enlargeable label="Themed">{() => <EnlargeToggle />}</Enlargeable>);

    // happy-dom does not enumerate custom properties; stand in for a browser
    // where the host sits in a themed subtree and the root does not.
    const declaration = (props: Record<string, string>) => {
      const names = Object.keys(props);
      return {
        length: names.length,
        item: (i: number) => names[i] ?? '',
        getPropertyValue: (name: string) => props[name] ?? '',
      } as unknown as CSSStyleDeclaration;
    };
    const computed = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((el) =>
        el === document.documentElement
          ? declaration({ '--accent': 'mint', '--radius': '4px' })
          : declaration({ '--accent': 'rebeccapurple', '--radius': '4px', color: 'red' }),
      );
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    computed.mockRestore();

    const scrim = document.querySelector<HTMLElement>('.enlargeable-dialog__scrim')!;
    expect(scrim.style.getPropertyValue('--accent')).toBe('rebeccapurple');
    expect(scrim.style.getPropertyValue('--radius')).toBe('');
  });

  it('hides its toggle and stays inline when disabled', () => {
    renderInRoot(
      <Enlargeable label="Off" enabled={false}>
        {({ enlarged }) => (
          <div data-testid="content" data-enlarged={enlarged}>
            <EnlargeToggle />
          </div>
        )}
      </Enlargeable>,
    );

    expect(screen.queryByRole('button', { name: 'Enlarge' })).toBeNull();
    expect(screen.getByTestId('content').getAttribute('data-enlarged')).toBe('false');
  });

  it('stays inline inside a transient popover that would close under it', () => {
    renderInRoot(
      <div role="dialog" aria-label="Pattern preview">
        <Enlargeable label="Snippet">{() => <EnlargeToggle />}</Enlargeable>
      </div>,
    );
    expect(screen.queryByRole('button', { name: 'Enlarge' })).toBeNull();
  });

  it('stacks above a modal host and keeps its Escape from the host', () => {
    const hostEscape = vi.fn();
    renderInRoot(
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Host modal"
        style={{ position: 'fixed', zIndex: 300 }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') hostEscape();
        }}
      >
        <Enlargeable label="Snippet">{() => <EnlargeToggle />}</Enlargeable>
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    const dialog = screen.getByRole('dialog', { name: 'Snippet' });
    expect(dialog.parentElement?.style.zIndex).toBe('301');

    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Exit enlarged view' }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('dialog', { name: 'Snippet' })).toBeNull();
    expect(hostEscape).not.toHaveBeenCalled();
  });

  it('follows a controlled open state', () => {
    function Host() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <span data-testid="state">{String(open)}</span>
          <Enlargeable label="Controlled" enlarged={open} onEnlargedChange={setOpen}>
            {() => <EnlargeToggle />}
          </Enlargeable>
        </>
      );
    }
    renderInRoot(<Host />);

    expect(screen.getByRole('dialog', { name: 'Controlled' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Exit enlarged view' }));
    expect(screen.getByTestId('state').textContent).toBe('false');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
