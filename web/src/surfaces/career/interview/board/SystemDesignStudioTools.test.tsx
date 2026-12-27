/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { buildArrowPoints, encodeStroke } from './ideaSketchStrokes';
import { createSystemElement } from './ideaSystemPrimitives';
import { getSystemDesignTemplate, instantiateSystemDesignTemplate } from './ideaSystemTemplates';
import {
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
  synthesizeDeepThoughtsForCanvas,
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemStudioTopBar,
} from './SystemDesignStudioTools';

const clipboard = vi.hoisted(() => ({ copyText: vi.fn(async (_text: string) => true) }));
vi.mock('@/platform/clipboard', () => clipboard);

afterEach(cleanup);

function drawer(collab: Partial<CanvasCollabApi> | null) {
  render(
    <CanvasCollabContext.Provider value={collab as CanvasCollabApi | null}>
      <SystemDeepThoughtsDrawer
        elements={instantiateSystemDesignTemplate('instagram')!.elements}
        activeTemplateId="instagram"
        onClose={() => {}}
      />
    </CanvasCollabContext.Provider>,
  );
}

describe('SystemDeepThoughtsDrawer', () => {
  it('gives the host and a solo viewer the probes and the template dossier', () => {
    drawer({ isCollaborating: true, isHost: true });
    expect(screen.getByTestId('sketch-deep-tab-probes')).toBeTruthy();
    expect(screen.getByText('Instagram — Deep Thoughts')).toBeTruthy();
    cleanup();
    drawer(null);
    expect(screen.getByTestId('sketch-deep-tab-probes')).toBeTruthy();
  });

  it('keeps interviewer probes and the template answer key from a guest in a room', () => {
    drawer({ isCollaborating: true, isHost: false });
    expect(screen.queryByTestId('sketch-deep-tab-probes')).toBeNull();
    expect(screen.getByText('Architecture Deep Thoughts')).toBeTruthy();
    expect(screen.queryByText(/Instagram/)).toBeNull();
  });

  it('falls back to a reachable tab when the viewer stops being the host', () => {
    const at = (isHost: boolean) => (
      <CanvasCollabContext.Provider value={{ isCollaborating: true, isHost } as CanvasCollabApi}>
        <SystemDeepThoughtsDrawer elements={[]} activeTemplateId={null} onClose={() => {}} />
      </CanvasCollabContext.Provider>
    );
    const { rerender } = render(at(true));
    fireEvent.click(screen.getByTestId('sketch-deep-tab-probes'));
    rerender(at(false));
    expect(screen.getByTestId('sketch-deep-panel-math')).toBeTruthy();
    expect(screen.getByTestId('sketch-deep-tab-math').tabIndex).toBe(0);
  });

  it('takes focus when it opens, closes on Escape and hands focus back', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const onClose = vi.fn();
    const { unmount } = render(
      <SystemDeepThoughtsDrawer elements={[]} activeTemplateId={null} onClose={onClose} />,
    );
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('SystemArchitectureLinterPopover', () => {
  it('does not call an empty canvas healthy', () => {
    const onClose = vi.fn();
    render(
      <SystemArchitectureLinterPopover
        elements={[]}
        onApplyFix={() => {}}
        onApplyAllFixes={() => {}}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId('sketch-linter-empty')).toBeTruthy();
    expect(screen.queryByText(/Production-Ready/)).toBeNull();
    expect(screen.queryByText(/Score 100/)).toBeNull();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('SystemDeepThoughtsDrawer export', () => {
  it("keeps a repeat copy's label for its full time", async () => {
    vi.useFakeTimers();
    try {
      drawer(null);
      fireEvent.click(screen.getByTestId('sketch-deep-tab-versions'));
      const button = () => screen.getByTestId('sketch-deep-copy-mermaid');
      const copy = async () => {
        fireEvent.click(button());
        await act(async () => {});
      };
      await copy();
      act(() => void vi.advanceTimersByTime(1000));
      await copy();
      act(() => void vi.advanceTimersByTime(1000));
      expect(button().textContent).toBe('Copied Mermaid!');
      act(() => void vi.advanceTimersByTime(600));
      expect(button().textContent).toBe('Copy Mermaid Flowchart');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SystemStudioTopBar', () => {
  const bar = (onCopySpec = vi.fn()) =>
    render(
      <SystemStudioTopBar
        elements={[createSystemElement('database', 10, 10, 'Orders DB')]}
        deepThoughtsOpen={false}
        linterOpen={false}
        trafficSimActive={false}
        gridMode="dots"
        onToggleDeepThoughts={() => {}}
        onToggleLinter={() => {}}
        onToggleTrafficSim={() => {}}
        onAutoLayout={() => {}}
        onOpenQuickInsert={() => {}}
        onCycleGridMode={() => {}}
        onCopySpec={onCopySpec}
      />,
    );

  it('says Copied only once the clipboard took the export', async () => {
    clipboard.copyText.mockResolvedValueOnce(false);
    const onCopySpec = vi.fn();
    bar(onCopySpec);
    fireEvent.click(screen.getByTestId('sketch-export-mermaid-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('sketch-export-mermaid-btn').textContent).toBe('Copy failed'),
    );
    expect(onCopySpec).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('sketch-export-rfc-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('sketch-export-rfc-btn').textContent).toBe('Copied!'),
    );
    expect(onCopySpec).toHaveBeenCalledWith('markdown');
  });

  // The first copy's revert timer used to cut the second copy's "Copied!" short.
  it("keeps a repeat copy's label for its full time", async () => {
    vi.useFakeTimers();
    try {
      bar();
      const button = () => screen.getByTestId('sketch-export-mermaid-btn');
      const copy = async () => {
        fireEvent.click(button());
        await act(async () => {});
      };
      await copy();
      act(() => void vi.advanceTimersByTime(1000));
      await copy();
      act(() => void vi.advanceTimersByTime(1000));
      expect(button().textContent).toBe('Copied!');
      act(() => void vi.advanceTimersByTime(600));
      expect(button().textContent).not.toBe('Copied!');
    } finally {
      vi.useRealTimers();
    }
  });

  it('exports the template dossier to the host only, never to a guest in a room', async () => {
    const copied = async (collab: Partial<CanvasCollabApi>) => {
      clipboard.copyText.mockClear();
      render(
        <CanvasCollabContext.Provider value={collab as CanvasCollabApi}>
          <SystemStudioTopBar
            elements={instantiateSystemDesignTemplate('instagram')!.elements}
            activeTemplateId="instagram"
            deepThoughtsOpen={false}
            linterOpen={false}
            trafficSimActive={false}
            gridMode="dots"
            onToggleDeepThoughts={() => {}}
            onToggleLinter={() => {}}
            onToggleTrafficSim={() => {}}
            onAutoLayout={() => {}}
            onOpenQuickInsert={() => {}}
            onCycleGridMode={() => {}}
          />
        </CanvasCollabContext.Provider>,
      );
      fireEvent.click(screen.getByTestId('sketch-export-rfc-btn'));
      await waitFor(() => expect(clipboard.copyText).toHaveBeenCalled());
      const text = clipboard.copyText.mock.calls[0]![0];
      cleanup();
      return text;
    };
    expect(await copied({ isCollaborating: true, isHost: true })).toMatch(/^# Instagram/);
    const guest = await copied({ isCollaborating: true, isHost: false });
    expect(guest).toMatch(/^# System Architecture RFC/);
    expect(guest).not.toMatch(/Instagram/);
  });

  it('shows no health score for an empty canvas', () => {
    render(
      <SystemStudioTopBar
        elements={[]}
        deepThoughtsOpen={false}
        linterOpen={false}
        trafficSimActive={false}
        gridMode="dots"
        onToggleDeepThoughts={() => {}}
        onToggleLinter={() => {}}
        onToggleTrafficSim={() => {}}
        onAutoLayout={() => {}}
        onOpenQuickInsert={() => {}}
        onCycleGridMode={() => {}}
      />,
    );
    expect(screen.getByTestId('sketch-linter-btn').textContent).toBe('Health —');
  });
});

function arrow(from: [number, number], to: [number, number]): string {
  return encodeStroke({
    color: '#1e293b',
    size: 3,
    mode: 'pen',
    points: buildArrowPoints(from, to),
  })!;
}

describe('system architecture exports', () => {
  const client = { ...createSystemElement('client', 0, 100, 'Client'), id: 'client' };
  const cdn = { ...createSystemElement('cdn', 300, 100, 'CDN'), id: 'cdn' };
  const db = { ...createSystemElement('database', 600, 100, 'Orders DB'), id: 'db' };

  it('exports only the connections drawn on the canvas', () => {
    const wired = arrow(
      [client.x + client.width, client.y + client.height / 2],
      [cdn.x, cdn.y + cdn.height / 2],
    );
    const mermaid = exportSystemArchitectureMermaid([client, cdn, db], 'Design', [wired]);
    const edges = mermaid.split('\n').filter((line) => line.includes('-->'));
    expect(edges).toEqual(['  client --> cdn']);
  });

  it('lists nodes without inventing links when no strokes are given', () => {
    const mermaid = exportSystemArchitectureMermaid([client, cdn, db]);
    expect(mermaid).not.toContain('-->');
    expect(mermaid).toContain('Connections are not included');
  });

  it('writes peer labels into Mermaid as entity codes, never markup', () => {
    const node = { ...cdn, label: 'Edge\n"CDN"', subLabel: '<img src=x onerror=alert(1)>' };
    const mermaid = exportSystemArchitectureMermaid([node], 'Design', []);
    expect(mermaid).not.toContain('<img');
    expect(mermaid).toContain('#lt;img src=x onerror=alert(1)#gt;');
    expect(mermaid).toContain('Edge #quot;CDN#quot;');
  });

  it('keeps pipes and line breaks inside one RFC table cell', () => {
    const node = { ...db, note: 'Reads | writes split\nsharded by user' };
    const row = exportSystemArchitectureMarkdown([node], null, 'v3', [])
      .split('\n')
      .find((line) => line.startsWith('| **Orders DB**'))!;
    expect(row).toContain('Reads \\| writes split<br>sharded by user');
    expect(row.split(/(?<!\\)\|/).length).toBe(8);
  });

  it('stops describing the template once the diagram grows away from it', () => {
    const template = getSystemDesignTemplate('instagram')!;
    const applied = instantiateSystemDesignTemplate('instagram')!.elements;
    expect(synthesizeDeepThoughtsForCanvas(applied, template)).toBe(template.deepThoughts);
    const diverged = [...applied.slice(0, 2), createSystemElement('queue', 10, 10)];
    expect(synthesizeDeepThoughtsForCanvas(diverged, template)).not.toBe(template.deepThoughts);
    expect(exportSystemArchitectureMarkdown(diverged, template)).toContain(
      '# System Architecture RFC',
    );
  });
});
