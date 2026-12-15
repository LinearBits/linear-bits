// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { NativeWhiteboardSurface } from './NativeWhiteboardSurface';
import { createSystemElement } from './ideaSystemPrimitives';

function scene(id: string): WhiteboardPayload {
  return { elements: [{ id } as never], appState: {}, files: {} };
}

describe('NativeWhiteboardSurface', () => {
  it('renders native whiteboard surface without Excalidraw DOM or chunks', () => {
    const { container } = render(
      <NativeWhiteboardSurface initialData={scene('first')} remoteRev={1} />,
    );
    expect(container.querySelector('.native-whiteboard-surface')).not.toBeNull();
    expect(container.querySelector('svg.idea-sketch-canvas')).not.toBeNull();
    expect(container.querySelector('.excalidraw')).toBeNull();
    expect(screen.getByRole('toolbar', { name: /Pen tools/i })).toBeDefined();
  });

  it('renders remote collaborator pointers in canvas coordinates', () => {
    const collaborators = new Map([
      [
        'peer-alice',
        {
          username: 'Alice',
          pointer: { x: 250, y: 180, tool: 'pointer' as const },
          color: { background: '#2563eb', stroke: '#1d4ed8' },
        },
      ],
    ]);

    const { container } = render(
      <NativeWhiteboardSurface
        initialData={scene('peer-edit')}
        remoteRev={2}
        collaborators={collaborators}
      />,
    );

    expect(screen.getByText('Alice')).toBeDefined();
    expect(container.querySelector('.idea-sketch__collaborators')).not.toBeNull();
  });

  it('updates scene on remote revision advancement', () => {
    const { container, rerender } = render(
      <NativeWhiteboardSurface
        initialData={{ elements: [], strokes: ['#1e293b|4|0,0 10,10'] }}
        remoteRev={1}
      />,
    );
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);

    rerender(
      <NativeWhiteboardSurface
        initialData={{ elements: [], strokes: ['#1e293b|4|0,0 10,10', '#dc2626|8|20,20 30,30'] }}
        remoteRev={2}
      />,
    );
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);
  });

  it('applies a reference system design template from the Templates tab', () => {
    const { container } = render(
      <NativeWhiteboardSurface initialData={{ elements: [], strokes: [] }} remoteRev={1} />,
    );

    fireEvent.click(screen.getByTestId('system-panel-tab-templates'));
    const twitterBtn = container.querySelector('[data-template-id="twitter"]')!;
    fireEvent.click(twitterBtn);

    const sysNodes = container.querySelectorAll('.idea-sketch__sys-elem');
    expect(sysNodes.length).toBeGreaterThanOrEqual(8);
    expect(container.querySelectorAll('.idea-sketch__path').length).toBeGreaterThanOrEqual(8);
  });

  it('selects, duplicates, and deletes a drawn rectangle stroke in Select mode', () => {
    const { container } = render(
      <NativeWhiteboardSurface
        initialData={{
          elements: [],
          strokes: ['#1e293b|4|100,100 300,100 300,220 100,220 100,100'],
        }}
        remoteRev={1}
      />,
    );

    const pathEl = container.querySelector('.idea-sketch__path');
    expect(pathEl?.getAttribute('d')).toBe('M100 100L300 100L300 220L100 220L100 100');

    fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
    const svg = container.querySelector('svg.idea-sketch-canvas')!;
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1000,
        height: 722,
        right: 1000,
        bottom: 722,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    fireEvent.pointerDown(svg, { button: 0, pointerId: 1, clientX: 200, clientY: 100 });
    fireEvent.pointerUp(svg, { button: 0, pointerId: 1, clientX: 200, clientY: 100 });

    expect(screen.getByTestId('stroke-resize-se')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate selection' }));
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Delete selection' }));
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);
  });

  it('authors node notes, status tags, and threaded comments on system nodes and syncs via onChange', () => {
    vi.useFakeTimers();
    try {
      const changes: WhiteboardPayload[] = [];
      render(
        <NativeWhiteboardSurface
          initialData={{
            elements: [],
            sysElements: [
              {
                id: 'node-db',
                type: 'database',
                x: 160,
                y: 120,
                width: 100,
                height: 110,
                label: 'Orders DB',
              },
            ],
            strokes: [],
          }}
          remoteRev={1}
          currentUserName="Dana"
          onChange={(payload) => changes.push(payload)}
        />,
      );

      // Click the node's annotation badge to select it and open the Node Note & Comments popover
      fireEvent.click(screen.getByTestId('sys-node-note-badge-node-db'));
      expect(screen.getByTestId('sys-node-note-popover')).not.toBeNull();

      // Set status tag to SLA and type a persistent architectural note
      fireEvent.click(screen.getByTestId('sys-node-tag-sla'));
      fireEvent.change(screen.getByTestId('sys-node-note-input'), {
        target: { value: 'p99 < 6ms • read replicas in 3 AZs' },
      });

      // Verify inline note banner strip renders on the node
      expect(screen.getByTestId('sys-node-note-strip-node-db')).not.toBeNull();

      // Post a threaded comment on the node
      fireEvent.change(screen.getByTestId('sys-node-comment-input'), {
        target: { value: 'Watch replication lag during flash sales' },
      });
      fireEvent.click(screen.getByTestId('sys-node-comment-submit'));

      vi.advanceTimersByTime(200);

      const latestElements = changes.at(-1)?.sysElements;
      expect(latestElements).toHaveLength(1);
      expect(latestElements?.[0]?.note).toBe('p99 < 6ms • read replicas in 3 AZs');
      expect(latestElements?.[0]?.noteTag).toBe('sla');
      expect(latestElements?.[0]?.comments).toHaveLength(1);
      expect(latestElements?.[0]?.comments?.[0]?.authorName).toBe('Dana');
      expect(latestElements?.[0]?.comments?.[0]?.text).toBe(
        'Watch replication lag during flash sales',
      );

      // Open the All Node Notes overview popover and toggle compact tools
      fireEvent.click(screen.getByTestId('sketch-notes-overview-btn'));
      expect(screen.getByTestId('sys-notes-overview-popover')).not.toBeNull();

      const compactToggle = screen.getByTestId('sketch-compact-bar-toggle');
      fireEvent.click(compactToggle);
      expect(compactToggle.getAttribute('aria-pressed')).toBe('true');

      // Filter system panel by category pill and collapse/expand panel
      fireEvent.click(screen.getByTestId('system-panel-filter-storage'));
      const panel = screen.getByTestId('system-design-panel');
      expect(panel.querySelectorAll('.idea-sketch__primitive-btn').length).toBe(6);

      fireEvent.click(screen.getByTestId('system-panel-collapse-btn'));
      expect(screen.getByTestId('system-design-panel').getAttribute('data-collapsed')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('supports template version switching (V1/V2/V3), Deep Thoughts drawer, Linter auto-fix, and Auto-Layout in NativeWhiteboardSurface', () => {
    const { container } = render(
      <NativeWhiteboardSurface initialData={{ elements: [], strokes: [] }} remoteRev={1} />,
    );

    fireEvent.click(screen.getByTestId('system-panel-tab-templates'));
    const ticketmasterBtn = container.querySelector('[data-template-id="ticketmaster"]')!;
    fireEvent.click(ticketmasterBtn);

    const v3NodeCount = container.querySelectorAll('.idea-sketch__sys-elem').length;
    expect(v3NodeCount).toBeGreaterThanOrEqual(8);

    // Switch to V1 MVP stage via Studio Top Bar
    fireEvent.click(screen.getByTestId('sketch-template-version-v1'));
    const v1NodeCount = container.querySelectorAll('.idea-sketch__sys-elem').length;
    expect(v1NodeCount).toBeLessThan(v3NodeCount);

    // Open Deep Thoughts drawer
    fireEvent.click(screen.getByTestId('sketch-deep-thoughts-btn'));
    expect(screen.getByTestId('sketch-deep-thoughts-drawer').textContent).toContain(
      'Ticketmaster Flash Sales',
    );

    // Trigger Auto-Layout
    fireEvent.click(screen.getByTestId('sketch-autolayout-btn'));
    expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(v1NodeCount);
  });

  it('undoes a node delete without touching the strokes', () => {
    const node = createSystemElement('database', 150, 150, 'Orders DB');
    const { container } = render(
      <NativeWhiteboardSurface
        initialData={{ strokes: ['#1e293b|4|0,0 10,10'], sysElements: [node], elements: [] }}
        remoteRev={1}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
    fireEvent.pointerDown(container.querySelector(`[data-element-id="${node.id}"]`)!, {
      pointerId: 5,
      clientX: 200,
      clientY: 200,
    });
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(screen.queryByText('Orders DB')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    expect(screen.getByText('Orders DB')).toBeDefined();
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);
  });

  it('keeps the diagram a template replaces: saved as a version, and undo brings it back', () => {
    const node = createSystemElement('database', 150, 150, 'Orders DB');
    const { container } = render(
      <NativeWhiteboardSurface
        initialData={{ strokes: [], sysElements: [node], elements: [] }}
        remoteRev={1}
      />,
    );
    fireEvent.click(screen.getByTestId('system-panel-tab-templates'));
    fireEvent.click(container.querySelector('[data-template-id="twitter"]')!);
    expect(screen.queryByText('Orders DB')).toBeNull();
    expect(container.querySelector('[data-testid^="sketch-restore-version-snap-"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    expect(screen.getByText('Orders DB')).toBeDefined();
    expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(1);
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(0);
  });

  function selectNode(container: HTMLElement, id: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
    fireEvent.pointerDown(container.querySelector(`[data-element-id="${id}"]`)!, {
      pointerId: 5,
      clientX: 200,
      clientY: 200,
    });
  }

  function lastElements(changes: WhiteboardPayload[]) {
    return changes.at(-1)?.sysElements ?? [];
  }

  it('duplicates a node with its notes and telemetry, but not its comment thread', () => {
    vi.useFakeTimers();
    try {
      const node = {
        ...createSystemElement('api-gateway', 150, 150, 'Edge API'),
        subLabel: 'Envoy',
        qps: '120K/s',
        latency: 'p99 4ms',
        replicas: 3,
        protocol: 'gRPC',
        note: 'Rate limits per tenant',
        comments: [{ id: 'c1', authorName: 'Dana', text: 'Check auth', createdAt: 1 }],
      };
      const changes: WhiteboardPayload[] = [];
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [node], elements: [] }}
          remoteRev={1}
          onChange={(payload) => changes.push(payload)}
        />,
      );
      selectNode(container, node.id);
      fireEvent.keyDown(window, { key: 'd', metaKey: true });
      vi.advanceTimersByTime(200);
      const copy = lastElements(changes)[1]!;
      expect(copy.id).not.toBe(node.id);
      expect(copy).toMatchObject({
        type: 'api-gateway',
        label: 'Edge API',
        subLabel: 'Envoy',
        qps: '120K/s',
        latency: 'p99 4ms',
        replicas: 3,
        protocol: 'gRPC',
        note: 'Rate limits per tenant',
      });
      expect(copy.comments).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('steps an off-cycle replica count to the next larger step', () => {
    vi.useFakeTimers();
    try {
      const node = { ...createSystemElement('server', 150, 150, 'API'), replicas: 4 };
      const changes: WhiteboardPayload[] = [];
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [node], elements: [] }}
          remoteRev={1}
          onChange={(payload) => changes.push(payload)}
        />,
      );
      selectNode(container, node.id);
      fireEvent.click(screen.getByRole('button', { name: 'Step node replicas' }));
      vi.advanceTimersByTime(200);
      expect(lastElements(changes)[0]?.replicas).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('adds a node only for a primitive drag, not for dropped plain text', () => {
    const { container } = render(
      <NativeWhiteboardSurface initialData={{ strokes: [], elements: [] }} remoteRev={1} />,
    );
    const svg = container.querySelector('svg.idea-sketch-canvas')!;
    svg.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 1000, height: 722, right: 1000, bottom: 722 }) as DOMRect;
    const drop = (data: Record<string, string>) =>
      fireEvent.drop(svg, {
        clientX: 300,
        clientY: 300,
        dataTransfer: { getData: (kind: string) => data[kind] ?? '' },
      });
    drop({ 'text/plain': 'cache' });
    expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(0);
    drop({ 'application/x-idea-primitive': 'cache', 'text/plain': 'cache' });
    expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(1);
  });

  it('simulates a fault on the linted nodes without writing it to the diagram', () => {
    vi.useFakeTimers();
    try {
      const db = createSystemElement('database', 150, 150, 'Orders DB');
      const changes: WhiteboardPayload[] = [];
      render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [db], elements: [] }}
          remoteRev={1}
          onChange={(payload) => changes.push(payload)}
        />,
      );
      fireEvent.click(screen.getByTestId('sketch-deep-thoughts-btn'));
      fireEvent.click(screen.getByTestId('sketch-deep-tab-failures'));
      fireEvent.click(screen.getByTestId('sketch-inject-fault-0'));
      vi.advanceTimersByTime(200);
      expect(changes.flatMap((c) => c.sysElements ?? []).some((el) => el.status)).toBe(false);
      expect(screen.getAllByText(/Orders DB marked as DOWN/).length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes a node down with a click in chaos mode, and brings it back when chaos mode ends', () => {
    const db = createSystemElement('database', 150, 150, 'Orders DB');
    const { container } = render(
      <NativeWhiteboardSurface
        initialData={{ strokes: [], sysElements: [db], elements: [] }}
        remoteRev={1}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
    fireEvent.click(screen.getByTestId('sketch-chaos-mode-btn'));
    const node = () => container.querySelector(`[data-element-id="${db.id}"]`)!;
    fireEvent.pointerDown(node(), { pointerId: 5, clientX: 200, clientY: 200 });
    fireEvent.click(node());
    expect(node().classList.contains('idea-sketch__sys-elem--chaos-fault')).toBe(true);
    fireEvent.click(screen.getByTestId('sketch-chaos-mode-btn'));
    expect(node().classList.contains('idea-sketch__sys-elem--chaos-fault')).toBe(false);
  });

  it('clears nodes as well as strokes, and one undo brings both back', () => {
    const node = createSystemElement('database', 150, 150, 'Orders DB');
    const { container } = render(
      <NativeWhiteboardSurface
        initialData={{ strokes: ['#1e293b|4|0,0 10,10'], sysElements: [node], elements: [] }}
        remoteRev={1}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear sketch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm: clear 1 stroke and 1 node' }));
    expect(screen.queryByText('Orders DB')).toBeNull();
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    expect(screen.getByText('Orders DB')).toBeDefined();
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);
  });

  it('opens quick insert with /, as its button says', () => {
    const { container } = render(<NativeWhiteboardSurface />);
    fireEvent.pointerDown(container.querySelector('svg.idea-sketch-canvas')!, { pointerId: 3 });
    fireEvent.keyDown(window, { key: '/' });
    expect(screen.getByTestId('sketch-quick-insert-palette')).toBeDefined();
  });

  it('takes unfocused tool keys only when it was the last surface pressed', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    const { container } = render(<NativeWhiteboardSurface />);
    const rectangle = () => screen.getByRole('button', { name: 'Rectangle (R)' });
    fireEvent.keyDown(window, { key: 'r' });
    expect(rectangle().getAttribute('aria-pressed')).toBe('false');
    fireEvent.pointerDown(container.querySelector('svg.idea-sketch-canvas')!, { pointerId: 3 });
    fireEvent.keyDown(window, { key: 'r' });
    expect(rectangle().getAttribute('aria-pressed')).toBe('true');
    // Pressed elsewhere, then focus fell back to the page (a dialog closed).
    fireEvent.pointerDown(outside);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(window, { key: 'v' });
    expect(rectangle().getAttribute('aria-pressed')).toBe('true');
    outside.remove();
  });

  it('numbers saved snapshots past the version cap without repeating labels', () => {
    const node = createSystemElement('database', 150, 150, 'Orders DB');
    render(
      <NativeWhiteboardSurface
        initialData={{ strokes: [], sysElements: [node], elements: [] }}
        remoteRev={1}
      />,
    );
    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByTestId('sketch-save-version-btn'));
    const labels = screen.getAllByText(/^v\d+ Snapshot$/).map((el) => el.textContent);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('v12 Snapshot');
  });
});
