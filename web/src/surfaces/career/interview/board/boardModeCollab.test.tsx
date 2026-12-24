/** @vitest-environment happy-dom */
import { cleanup as removeRendered } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import * as Y from 'yjs';
import { BOARD_MODES, getBoardMode, type BoardModeId } from './boardModeRegistry';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  IDEA_NOTE_LIMIT,
  readIdeaBoard,
  removeInterviewCardsFromBoard,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaSection,
} from './ideaBoardDocument';
import { applyBoardBlueprint, type BoardBlueprint, type BlueprintBoard } from './ideaBoardPresets';
import {
  BOARD_SHARE_TYPE,
  applySharedBoard,
  exportBoardJson,
  parseBoardJson,
} from './ideaBoardShare';

function docBoard(doc: Y.Doc): BlueprintBoard {
  const snapshot = readIdeaBoard(doc);
  return {
    checkpoint: vi.fn(),
    transact: <T,>(fn: (d: any) => T): T => fn(doc),
    notes: snapshot.notes,
    sections: snapshot.sections,
    links: snapshot.links,
    addSection: (point: { x: number; y: number }) => addIdeaSection(doc, point),
    updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
      updateIdeaSection(doc, id, change),
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null,
      preset: Parameters<typeof addIdeaNote>[4],
    ) => addIdeaNote(doc, point, 'importer', sectionId, preset),
    updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
      updateIdeaNote(doc, id, change),
    updateNoteBlocks: (id: string, json: string) => updateIdeaNoteBlocks(doc, id, json),
    addLink: (...args: Parameters<typeof addIdeaLink> extends [unknown, ...infer R] ? R : never) =>
      addIdeaLink(doc, ...args),
  } as unknown as BlueprintBoard;
}

// The context menu adds its listeners from a short timer: one left on screen fires it after the test window is gone.
afterEach(removeRendered);

describe('boardModeRegistry', () => {
  it('registers all 5 modes with expected definitions', () => {
    const modeIds = BOARD_MODES.map((m) => m.id);
    expect(modeIds).toEqual(['interview', 'retro', 'study', 'workshop', 'freeform']);

    const interview = getBoardMode('interview');
    expect(interview.label).toBe('Interview');
    expect(interview.hasDock).toBe(true);
    expect(interview.dockTabs).toContain('setup');
    expect(interview.dockTabs).toContain('questions');
    expect(interview.dockTabs).toContain('scorecard');

    const retro = getBoardMode('retro');
    expect(retro.label).toBe('Retrospective');
    expect(retro.hasDock).toBe(true);
    expect(retro.dockTabs).toEqual(['reveal', 'tally', 'export', 'timer']);

    const study = getBoardMode('study');
    expect(study.hasDock).toBe(true);
    expect(study.dockTabs).toEqual(['session-notes']);

    const workshop = getBoardMode('workshop');
    expect(workshop.hasDock).toBe(false);
    expect(workshop.dockTabs).toHaveLength(0);

    const freeform = getBoardMode('freeform');
    expect(freeform.hasDock).toBe(false);

    // One source for the dock: the tab ids are the specs' ids, in order.
    for (const mode of BOARD_MODES) {
      expect(mode.dockTabs).toEqual(mode.dockTabSpecs.map((tab) => tab.id));
      for (const cluster of mode.clusters ?? [])
        for (const id of cluster.tabIds) expect(mode.dockTabs).toContain(id);
    }
  });

  it('falls back to interview mode on undefined or invalid mode ID', () => {
    expect(getBoardMode(undefined).id).toBe('interview');
    expect(getBoardMode(null).id).toBe('interview');
    expect(getBoardMode('unknown-mode' as BoardModeId).id).toBe('interview');
  });
});

describe('removeInterviewCardsFromBoard migration', () => {
  it('removes interview-kind notes and their isolated sections without touching shared cards', () => {
    const doc = new Y.Doc();

    // Shared section with shared notes
    const sharedSection = addIdeaSection(doc, { x: 0, y: 0 })!;
    const sharedNote1 = addIdeaNote(doc, { x: 20, y: 40 }, 'Host', sharedSection, {
      kind: 'idea',
      title: 'Problem Statement',
      body: 'Find two sum',
    })!;
    const sharedNote2 = addIdeaNote(doc, { x: 300, y: 40 }, 'Host', sharedSection, {
      kind: 'code',
      title: 'Solution.ts',
      body: 'function solve() {}',
    })!;

    // Legacy interview section holding ONLY interview cards
    const interviewSection = addIdeaSection(doc, { x: 800, y: 0 })!;
    const interviewNote1 = addIdeaNote(doc, { x: 820, y: 40 }, 'Host', interviewSection, {
      kind: 'interview',
      title: 'Scorecard',
      body: 'Candidate rubrics',
    })!;
    const interviewNote2 = addIdeaNote(doc, { x: 820, y: 300 }, 'Host', interviewSection, {
      kind: 'interview',
      title: 'Private Notes',
      body: 'Candidate notes',
    })!;

    // Link between shared note and interview note
    const crossLink = addIdeaLink(doc, sharedNote1, interviewNote1)!;
    // Link between shared notes
    const sharedLink = addIdeaLink(doc, sharedNote1, sharedNote2)!;

    // Run migration
    const removedCount = removeInterviewCardsFromBoard(doc);
    expect(removedCount).toBe(2);

    const snapshot = readIdeaBoard(doc);
    const noteIds = snapshot.notes.map((n) => n.id);
    expect(noteIds).toContain(sharedNote1);
    expect(noteIds).toContain(sharedNote2);
    expect(noteIds).not.toContain(interviewNote1);
    expect(noteIds).not.toContain(interviewNote2);

    // Interview section should be deleted because it held only interview notes
    const sectionIds = snapshot.sections.map((s) => s.id);
    expect(sectionIds).toContain(sharedSection);
    expect(sectionIds).not.toContain(interviewSection);

    // Cross-link deleted, shared link preserved
    const linkIds = snapshot.links.map((l) => l.id);
    expect(linkIds).toContain(sharedLink);
    expect(linkIds).not.toContain(crossLink);
  });

  it('returns 0 when no interview cards exist', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'idea',
      title: 'Regular Note',
    });

    expect(removeInterviewCardsFromBoard(doc)).toBe(0);
  });
});

describe('JSON export and import sanitization', () => {
  it('excludes interview-kind cards from exported JSON', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'idea',
      title: 'Architecture Overview',
      body: 'Shared discussion',
    });
    addIdeaNote(doc, { x: 200, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Host Evaluation',
      body: 'Private scorecard',
    });

    const snapshot = readIdeaBoard(doc);
    const json = exportBoardJson(snapshot);
    const parsed = JSON.parse(json);

    expect(parsed.type).toBe(BOARD_SHARE_TYPE);
    expect(parsed.notes).toHaveLength(1);
    expect(parsed.notes[0].title).toBe('Architecture Overview');
    expect(parsed.notes[0].kind).toBe('idea');
  });

  it('strips legacy interview cards on JSON import', () => {
    const legacyPayload = JSON.stringify({
      type: BOARD_SHARE_TYPE,
      version: 1,
      exportedAt: new Date().toISOString(),
      sections: [],
      notes: [
        {
          key: 'n1',
          kind: 'idea',
          title: 'Design Doc',
          x: 0,
          y: 0,
        },
        {
          key: 'n2',
          kind: 'interview',
          title: 'Rubric Scores',
          x: 100,
          y: 100,
        },
      ],
      links: [],
    });

    const blueprint = parseBoardJson(legacyPayload);
    expect(blueprint).not.toBeNull();
    expect(blueprint?.notes).toHaveLength(1);
    expect(blueprint?.notes[0]?.title).toBe('Design Doc');
    expect(blueprint?.notes[0]?.kind).toBe('idea');
  });

  it('losslessly round-trips shared cards through JSON', () => {
    const doc1 = new Y.Doc();
    const secId = addIdeaSection(doc1, { x: 0, y: 0 })!;
    addIdeaNote(doc1, { x: 50, y: 50 }, 'Host', secId, {
      kind: 'code',
      title: 'Main.py',
      body: 'print("hello")',
      color: 'sky',
    })!;

    const snapshot1 = readIdeaBoard(doc1);
    const json = exportBoardJson(snapshot1);
    const blueprint = parseBoardJson(json);
    expect(blueprint).not.toBeNull();

    const doc2 = new Y.Doc();
    const applied = applySharedBoard(docBoard(doc2), blueprint!, { x: 500, y: 500 });
    expect(applied.noteIds).toHaveLength(1);
    expect(applied.sectionIds).toHaveLength(1);

    const snapshot2 = readIdeaBoard(doc2);
    expect(snapshot2.notes[0]?.title).toBe('Main.py');
    expect(snapshot2.notes[0]?.kind).toBe('code');
    expect(snapshot2.notes[0]?.color).toBe('sky');
  });
});

describe('all-or-nothing blueprint template capacity refusal', () => {
  it('refuses blueprint insertion if it would exceed board capacity', () => {
    const addedNotes: any[] = [];
    const fakeBoard: BlueprintBoard = {
      checkpoint: () => {},
      transact: <T,>(fn: (doc: any) => T): T => fn({ transact: (f: () => any) => f() }),
      notes: new Array(IDEA_NOTE_LIMIT - 1).fill({ id: 'dummy' }),
      sections: [],
      links: [],
      addSection: () => 's1',
      updateSection: () => {},
      addNote: (_pos, _sec, fields) => {
        addedNotes.push(fields);
        return `n-${addedNotes.length}`;
      },
      updateNote: () => {},
      updateNoteBlocks: () => undefined,
      addLink: () => 'l1',
    };

    const blueprint: BoardBlueprint = {
      sections: [],
      notes: [
        { key: '1', kind: 'idea', title: 'Note 1', x: 0, y: 0 },
        { key: '2', kind: 'idea', title: 'Note 2', x: 50, y: 0 },
      ],
      links: [],
    };

    const result = applyBoardBlueprint(fakeBoard, blueprint, { x: 0, y: 0 });
    expect(result.refused).toBeDefined();
    expect(result.refused).toContain('Not enough room');
    expect(result.noteIds).toHaveLength(0);
    expect(addedNotes).toHaveLength(0); // Nothing added
  });
});

describe('BoardModeControl UI', () => {
  it('renders current mode and opens the mode menu to select a new mode', async () => {
    const onSelectMode = vi.fn();
    const { render, screen, fireEvent, cleanup } = await import('@testing-library/react');
    const { BoardModeControl, SWITCHABLE_BOARD_MODES } = await import('./BoardModeControl');

    expect(SWITCHABLE_BOARD_MODES).toHaveLength(5);

    render(<BoardModeControl mode={getBoardMode('interview')} onSelectMode={onSelectMode} />);

    const trigger = screen.getByRole('button', { name: /mode: interview/i });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /retrospective/i }));
    expect(onSelectMode).toHaveBeenCalledWith('retro');
    cleanup();
  });
});

describe('BoardModeDock UI and visibility by role', () => {
  it('groups interview panels in one picker and hides when hidden or the mode has no dock', async () => {
    const { fireEvent, render, screen, within } = await import('@testing-library/react');
    const { ToolkitRoomScope } = await import('../toolkit/toolkitRoom');
    const { ToolkitStoreProvider } = await import('../toolkit/toolkitStore');
    const { TOOLKIT_TOOLS } = await import('../toolkit/toolkitRegistry');
    const { BoardModeDock } = await import('./BoardModeDock');

    const { rerender } = render(
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardModeDock mode={getBoardMode('interview')} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>,
    );

    const dock = screen.getByRole('complementary', { name: /interview facilitator dock/i });
    expect(dock).toBeDefined();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Choose Interview panel/ }));
    const menu = screen.getByRole('menu', { name: 'Interview panels' });
    expect(
      within(menu)
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual(['Prep & setup', 'Live interview', 'Evaluation']);
    expect(
      within(menu)
        .getAllByRole('menuitemcheckbox')
        .map((item) => item.textContent),
    ).toEqual(getBoardMode('interview').dockTabSpecs.map((tab) => tab.label));
    const items = within(menu).getAllByRole('menuitemcheckbox');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Interview panels' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /Choose Interview panel/ }),
    );

    // When hidden=true: dock element is hidden aria-hidden
    rerender(
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardModeDock mode={getBoardMode('interview')} hidden={true} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>,
    );
    expect(screen.queryByRole('complementary', { name: /interview facilitator dock/i })).toBeNull();

    // Freeform mode: hasDock is false, dock is hidden
    rerender(
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardModeDock mode={getBoardMode('freeform')} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>,
    );
    expect(screen.queryByRole('complementary', { name: /freeform facilitator dock/i })).toBeNull();
  });

  it("keeps each mode's open tab and collapsed state across mode changes and reloads", async () => {
    const { render, screen, fireEvent, cleanup } = await import('@testing-library/react');
    const { ToolkitRoomScope } = await import('../toolkit/toolkitRoom');
    const { ToolkitStoreProvider } = await import('../toolkit/toolkitStore');
    const { TOOLKIT_TOOLS } = await import('../toolkit/toolkitRegistry');
    const { BoardModeDock } = await import('./BoardModeDock');
    cleanup();
    localStorage.clear();
    const onSelectMode = vi.fn();
    const ui = (modeId: BoardModeId) => (
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardModeDock mode={getBoardMode(modeId)} onSelectMode={onSelectMode} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>
    );
    const picker = () => screen.getByRole('button', { name: /Choose .* panel; current/ });
    const minimized = () => screen.getByRole('complementary').hasAttribute('data-minimized');

    try {
      const { rerender, unmount } = render(ui('retro'));
      fireEvent.click(picker());
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Action items' }));
      expect(picker().textContent).toContain('Action items');
      expect(minimized()).toBe(false);
      // Another mode keeps its own state (Interview starts collapsed on Setup).
      rerender(ui('interview'));
      expect(picker().textContent).toContain('Setup');
      expect(minimized()).toBe(true);
      rerender(ui('retro'));
      expect(picker().textContent).toContain('Action items');
      expect(minimized()).toBe(false);

      // The panel's X collapses like the chevron, and both are remembered.
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
      expect(minimized()).toBe(true);
      unmount();
      render(ui('retro'));
      expect(minimized()).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Expand dock' }));
      expect(minimized()).toBe(false);
      expect(picker().textContent).toContain('Action items');

      // The dock's mode button opens the shared mode menu.
      fireEvent.click(screen.getByTitle('Switch board mode'));
      fireEvent.click(screen.getByRole('menuitemradio', { name: /workshop/i }));
      expect(onSelectMode).toHaveBeenCalledWith('workshop');
      expect(screen.queryByRole('menu')).toBeNull();
    } finally {
      cleanup();
      localStorage.clear();
    }
  });

  it('resizes the panel from the keyboard and drops a drag the dock did not outlive', async () => {
    const { render, screen, fireEvent, cleanup } = await import('@testing-library/react');
    const { ToolkitRoomScope } = await import('../toolkit/toolkitRoom');
    const { ToolkitStoreProvider } = await import('../toolkit/toolkitStore');
    const { TOOLKIT_TOOLS } = await import('../toolkit/toolkitRegistry');
    const { BoardModeDock } = await import('./BoardModeDock');
    cleanup();
    localStorage.clear();
    const key = 'linear-pad:dock-height:retro';
    try {
      const { unmount } = render(
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <BoardModeDock mode={getBoardMode('retro')} />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>,
      );
      const expand = screen.queryByRole('button', { name: 'Expand dock' });
      if (expand) fireEvent.click(expand);
      const handle = screen.getByRole('separator', { name: 'Resize dock panel' });
      expect(handle.tabIndex).toBe(0);
      const before = Number(handle.getAttribute('aria-valuenow'));
      fireEvent.keyDown(handle, { key: 'ArrowUp' });
      expect(handle.getAttribute('aria-valuenow')).toBe(String(before + 20));
      expect(localStorage.getItem(key)).toBe(String(before + 20));
      fireEvent.keyDown(handle, { key: 'Home' });
      expect(handle.getAttribute('aria-valuenow')).toBe('200');

      fireEvent.pointerDown(handle, { button: 0, clientY: 500 });
      unmount();
      fireEvent.pointerMove(window, { clientY: 300 });
      fireEvent.pointerUp(window, { clientY: 300 });
      expect(localStorage.getItem(key)).toBe('200');
    } finally {
      cleanup();
      localStorage.clear();
    }
  });

  it('opens interview panels in Interview mode only, never a same-named tab of another mode', async () => {
    const { act, render, screen, fireEvent, cleanup } = await import('@testing-library/react');
    const { ToolkitRoomScope } = await import('../toolkit/toolkitRoom');
    const { ToolkitStoreProvider } = await import('../toolkit/toolkitStore');
    const { TOOLKIT_TOOLS } = await import('../toolkit/toolkitRegistry');
    const { BoardModeDock } = await import('./BoardModeDock');
    const { requestInterviewPanel } = await import('./ideaInterviewPanels');
    const { CanvasCollabContext } =
      await import('@/surfaces/collaboration/collab/canvasCollabContext');
    cleanup();
    localStorage.clear();
    // A stale tab id from before Study's tab was renamed falls back to its first tab.
    localStorage.setItem('linear-pad:dock-tab:study', 'notes');
    // A solo board: the opened panel shows its host gate.
    const solo = { isCollaborating: false, isHost: false, session: { kind: 'solo' } } as never;
    const ui = (modeId: BoardModeId) => (
      <CanvasCollabContext.Provider value={solo}>
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <BoardModeDock mode={getBoardMode(modeId)} />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>
      </CanvasCollabContext.Provider>
    );
    try {
      const { rerender } = render(ui('study'));
      act(() => requestInterviewPanel('notes', { add: false }));
      expect(screen.getByRole('button', { name: 'Open Session notes' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Open Session notes' }));
      expect(screen.getByRole('button', { name: 'Close Session notes' })).toBeTruthy();
      rerender(ui('interview'));
      expect(screen.getByRole('complementary').hasAttribute('data-minimized')).toBe(true);
      act(() => requestInterviewPanel('notes', { add: false }));
      expect(
        screen.getByRole('button', { name: /Choose Interview panel; current Private notes/ }),
      ).toBeTruthy();
      expect(screen.getByRole('complementary').hasAttribute('data-minimized')).toBe(false);
    } finally {
      cleanup();
      localStorage.clear();
    }
  });

  it('hides dock for audience preview and screen-safe modes', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { ToolkitRoomScope } = await import('../toolkit/toolkitRoom');
    const { ToolkitStoreProvider } = await import('../toolkit/toolkitStore');
    const { TOOLKIT_TOOLS } = await import('../toolkit/toolkitRegistry');
    const { BoardModeDock } = await import('./BoardModeDock');
    const { setAudiencePreview, setScreenSafe } = await import('./boardShareView');

    const { rerender } = render(
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <BoardModeDock mode={getBoardMode('interview')} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>,
    );

    expect(
      screen.getByRole('complementary', { name: /interview facilitator dock/i }),
    ).toBeDefined();

    // Audience preview active -> dock hidden
    const runtime = createTestRuntime();
    setAudiencePreview(true, runtime);
    rerender(
      <RuntimeProvider runtime={runtime}>
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <BoardModeDock mode={getBoardMode('interview')} />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('complementary', { name: /interview facilitator dock/i })).toBeNull();
    setAudiencePreview(false, runtime);

    // Screen-safe mode active -> dock hidden
    setScreenSafe(true, runtime);
    rerender(
      <RuntimeProvider runtime={runtime}>
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <BoardModeDock mode={getBoardMode('interview')} />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('complementary', { name: /interview facilitator dock/i })).toBeNull();
    setScreenSafe(false, runtime);
  });
});

describe('IdeaBoardContextMenu item labels and integrity', () => {
  const dummyBoard: any = {
    canEdit: true,
    voterId: 'voter-1',
    notes: [],
    sections: [],
    links: [],
    updateNote: vi.fn(),
    setNoteMeta: vi.fn(),
    toggleVote: vi.fn(),
    removeNote: vi.fn(),
    updateSection: vi.fn(),
    removeSection: vi.fn(),
    styleLink: vi.fn(),
    reverseLink: vi.fn(),
    removeLink: vi.fn(),
    removeItems: vi.fn(),
    removeNoteBridged: vi.fn(),
    checkpoint: vi.fn(),
  };

  const defaultProps: any = {
    x: 100,
    y: 100,
    board: dummyBoard,
    pendingSource: null,
    onClose: vi.fn(),
    onAddNote: vi.fn(),
    onAddCatalog: vi.fn(),
    onAddAnimation: vi.fn(),
    onAddNoteToSection: vi.fn(),
    onOpenLibrary: vi.fn(),
    onConnect: vi.fn(),
    onReveal: vi.fn(),
    onEditLink: vi.fn(),
    onOpenSettings: vi.fn(),
    nodeActions: () => [],
    arrange: {
      autoLayout: vi.fn(),
      spread: vi.fn(),
      selectAll: vi.fn(),
      paste: vi.fn(),
    },
  };

  it('renders all stage context menu actions with full readable labels and no duplicates', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { IdeaBoardContextMenu } = await import('./IdeaBoardContextMenu');

    render(
      <IdeaBoardContextMenu
        {...defaultProps}
        target={{ kind: 'stage', point: { x: 50, y: 50 } }}
      />,
    );

    const menuitems = screen.getAllByRole('menuitem');
    expect(menuitems.length).toBeGreaterThan(0);

    const labels: string[] = [];
    for (const item of menuitems) {
      const text = item.textContent?.trim() ?? '';
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('…');
      expect(text).not.toContain('...');
      labels.push(text);
    }

    const uniqueLabels = new Set(labels);
    expect(uniqueLabels.size).toBe(labels.length);
  });

  it('renders all note context menu actions without ellipsis and no duplicates', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { IdeaBoardContextMenu } = await import('./IdeaBoardContextMenu');

    const sampleNote: any = {
      id: 'note-1',
      kind: 'idea',
      title: 'Brainstorm Card',
      body: 'Some ideas',
      color: 'sun',
      tags: [],
      meta: {},
      status: 'open',
      votes: [],
      x: 0,
      y: 0,
      strokes: [],
    };

    render(<IdeaBoardContextMenu {...defaultProps} target={{ kind: 'note', note: sampleNote }} />);

    const menuitems = screen.getAllByRole('menuitem');
    expect(menuitems.length).toBeGreaterThan(0);

    const labels: string[] = [];
    for (const item of menuitems) {
      const text = item.textContent?.trim() ?? '';
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('…');
      expect(text).not.toContain('...');
      labels.push(text);
    }

    const uniqueLabels = new Set(labels);
    expect(uniqueLabels.size).toBe(labels.length);
  });

  it('renders all section context menu actions without ellipsis and no duplicates', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { IdeaBoardContextMenu } = await import('./IdeaBoardContextMenu');

    const sampleSection: any = {
      id: 'sec-1',
      title: 'Workstream A',
      color: 'sky',
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    };

    render(
      <IdeaBoardContextMenu
        {...defaultProps}
        target={{ kind: 'section', section: sampleSection }}
      />,
    );

    const menuitems = screen.getAllByRole('menuitem');
    expect(menuitems.length).toBeGreaterThan(0);

    const labels: string[] = [];
    for (const item of menuitems) {
      const text = item.textContent?.trim() ?? '';
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('…');
      expect(text).not.toContain('...');
      labels.push(text);
    }

    const uniqueLabels = new Set(labels);
    expect(uniqueLabels.size).toBe(labels.length);
  });

  it('renders all link context menu actions without ellipsis and no duplicates', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { IdeaBoardContextMenu } = await import('./IdeaBoardContextMenu');

    const sampleLink: any = {
      id: 'link-1',
      source: 'note-1',
      target: 'note-2',
      label: 'Flow link',
      animated: false,
    };

    render(<IdeaBoardContextMenu {...defaultProps} target={{ kind: 'link', link: sampleLink }} />);

    const menuitems = screen.getAllByRole('menuitem');
    expect(menuitems.length).toBeGreaterThan(0);

    const labels: string[] = [];
    for (const item of menuitems) {
      const text = item.textContent?.trim() ?? '';
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('…');
      expect(text).not.toContain('...');
      labels.push(text);
    }

    const uniqueLabels = new Set(labels);
    expect(uniqueLabels.size).toBe(labels.length);
  });
});
