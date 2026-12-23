/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { TableIcon } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaNote } from './ideaBoardDocument';
import { cardSummary, nodeKind, referenceCodeHidden } from './ideaNodeKinds';
import { REFERENCE_SOLUTION_LINE, loadNodeKind, loadedNodeKind } from './ideaNodeLoader';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

vi.mock('./IdeaTraceTableCardBody', () => {
  const module: IdeaNodeKindModule = {
    kind: 'trace-table',
    label: 'Trace table',
    icon: TableIcon,
    size: { width: 460, height: 280 },
    minSize: { width: 340, height: 200 },
    Body: ({ note }) => <p>Trace body {note.title}</p>,
    Badge: () => <b>3 rows</b>,
    actions: () => [],
    edit: 'inline',
    summary: () => 'i · j · sum',
  };
  return { TRACE_TABLE_NODE: module };
});
vi.mock('./IdeaCodeCardBody', () => {
  const module: IdeaNodeKindModule = {
    kind: 'code',
    label: 'Code',
    icon: TableIcon,
    size: { width: 380, height: 240 },
    minSize: { width: 220, height: 120 },
    Body: () => <p>Code body</p>,
    edit: 'inline',
  };
  return { CODE_NODE: module };
});
vi.mock('./IdeaTestMatrixCardBody', () => {
  throw new Error('chunk failed');
});

function props(kind: IdeaNote['kind'], body = 'i = 0, j = 4'): IdeaNodeBodyProps {
  const note = { id: 'n1', kind, title: 'Walk', body, meta: {} } as unknown as IdeaNote;
  return {
    note,
    board: {} as IdeaBoardApi,
    env: {} as IdeaNodeBodyProps['env'],
    editing: false,
    setEditing: vi.fn(),
    selected: false,
    far: false,
  };
}

describe('code-split card kinds', () => {
  let runtime: AppRuntime;
  const wrap = (ui: React.ReactElement) => (
    <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>
  );

  beforeEach(() => {
    runtime = createTestRuntime();
  });

  afterEach(cleanup);

  it('draws the card text until the module arrives, then the body, without remounting', async () => {
    const kind = nodeKind('trace-table');
    expect(loadedNodeKind('trace-table', runtime)).toBeUndefined();
    expect(kind.summary).toBeUndefined();
    expect(kind.Badge).toBeUndefined();
    expect(kind.size).toEqual({ width: 460, height: 280 });

    const Body = kind.Body;
    const view = render(wrap(<Body {...props('trace-table')} />));
    expect(screen.getByText('i = 0, j = 4')).toBeTruthy();

    expect(await screen.findByText('Trace body Walk')).toBeTruthy();
    expect(nodeKind('trace-table').Body).toBe(Body);
    expect(loadedNodeKind('trace-table', runtime)?.summary?.(props('trace-table').note)).toBe(
      'i · j · sum',
    );
    expect(loadedNodeKind('trace-table', runtime)?.Badge).toBeDefined();
    view.unmount();
  });

  it('renders at once for a kind that has loaded', async () => {
    await loadNodeKind('trace-table', runtime);
    const Body = nodeKind('trace-table').Body;
    render(wrap(<Body {...props('trace-table')} />));
    expect(screen.getByText('Trace body Walk')).toBeTruthy();
  });

  it('says so when a kind cannot load', async () => {
    const Body = nodeKind('test-matrix').Body;
    render(wrap(<Body {...props('test-matrix')} />));
    expect((await screen.findByRole('alert')).textContent).toContain('This card could not load.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('never previews or summarises a reference solution before its gate can rule', () => {
    const base = props('code', 'func secret() {}').note;
    const reference = { ...base, meta: { problem: 'two-sum', reference: true } } as IdeaNote;
    expect(cardSummary(reference, runtime)).toBe(REFERENCE_SOLUTION_LINE);
    expect(referenceCodeHidden(reference, runtime)).toBe(true);
    expect(cardSummary(base, runtime)).toBe('func secret() {}');
    expect(referenceCodeHidden(base, runtime)).toBe(false);
    const Body = nodeKind('code').Body;
    render(wrap(<Body {...props('code')} note={reference} />));
    expect(screen.getByText(REFERENCE_SOLUTION_LINE)).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
  });

  it('keeps the text kinds in the board bundle', () => {
    expect(loadedNodeKind('idea', runtime)).toBeUndefined();
    const Body = nodeKind('idea').Body;
    expect(Body.name).not.toMatch(/LazyNodeBody/);
  });
});
