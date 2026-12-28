import { describe, expect, it } from 'vitest';
import {
  buildInterviewBoardNodes,
  buildPrepBoardNodes,
  dedupeConsoleChannelNodes,
  mergeInterviewNodes,
} from './interviewLayout';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';

describe('interviewLayout', () => {
  describe('buildPrepBoardNodes', () => {
    it('seeds the three setup cards in reading order: Setup, Plan, then the Session launch', () => {
      const nodes = buildPrepBoardNodes();
      expect(nodes.map((n) => n.data.kind)).toEqual([
        'prep-brief',
        'prep-agenda',
        'interview-session',
      ]);
      // Seed marker drives the one-time viewport retile, like the live board.
      expect(nodes.every((n) => n.data.interviewSeed)).toBe(true);
      expect(nodes.every((n) => n.data.collapsed === undefined)).toBe(true);
    });
  });

  describe('buildInterviewBoardNodes', () => {
    it('builds whiteboard + code by default with stable channel ids', () => {
      const nodes = buildInterviewBoardNodes(false);
      const kinds = nodes.map((n) => n.data.kind);
      expect(kinds).toContain('whiteboard');
      expect(kinds).toContain('collab-code');
      expect(kinds).not.toContain('notes');
      // Kind-as-id keeps Yjs map keys stable across rejoin so CRDT can't stack
      // parallel Boards/Codes from freshly minted unique ids.
      expect(nodes.find((n) => n.data.kind === 'whiteboard')?.id).toBe('whiteboard');
      expect(nodes.find((n) => n.data.kind === 'collab-code')?.id).toBe('collab-code');
    });

    it('includes notes when requested', () => {
      const nodes = buildInterviewBoardNodes(true);
      const kinds = nodes.map((n) => n.data.kind);
      expect(kinds).toContain('notes');
    });

    it('includes workbench panel when options specify it', () => {
      const nodes = buildInterviewBoardNodes({ includeProblem: true, includeNotes: false });
      const kinds = nodes.map((n) => n.data.kind);
      expect(kinds).toContain('workbench');
      expect(kinds).not.toContain('notes');
    });

    it('includes host-ops canvas nodes for object options by default', () => {
      const nodes = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const kinds = nodes.map((n) => n.data.kind);
      expect(kinds).toEqual(
        expect.arrayContaining([
          'whiteboard',
          'collab-code',
          'notes',
          'interview-session',
          'interview-evaluation',
        ]),
      );
      expect(kinds).not.toContain('interview-room');
      expect(kinds).not.toContain('interview-scorecard');
    });

    it('can opt out of host-ops nodes', () => {
      const nodes = buildInterviewBoardNodes({
        includeNotes: true,
        includeProblem: false,
        includeHostOps: false,
      });
      const kinds = nodes.map((n) => n.data.kind);
      expect(kinds).toContain('notes');
      expect(kinds.some((kind) => kind?.startsWith('interview-'))).toBe(false);
    });
  });

  describe('mergeInterviewNodes', () => {
    it('adds only kinds not already present', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'wb-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'whiteboard', title: 'Whiteboard', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const merged = mergeInterviewNodes(existing, incoming);

      const kinds = merged.map((n) => n.data.kind);
      expect(kinds.filter((k) => k === 'whiteboard')).toHaveLength(1);
      expect(kinds).toContain('collab-code');
      expect(kinds).toContain('notes');
      expect(kinds).toContain('interview-session');
      expect(kinds).toContain('interview-evaluation');
      expect(merged).toHaveLength(5);
    });

    it('preserves existing nodes and adds missing ones', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'custom-1',
          type: 'panel',
          position: { x: 10, y: 10 },
          data: { kind: 'viz', title: 'Viz', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes(false);
      const merged = mergeInterviewNodes(existing, incoming);

      expect(merged[0]!.id).toBe('custom-1');
      const newKinds = merged.slice(1).map((n) => n.data.kind);
      expect(newKinds).toContain('whiteboard');
      expect(newKinds).toContain('collab-code');
      expect(newKinds).not.toContain('interview-room');
    });

    it('returns same array when all kinds already exist', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'wb-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'whiteboard', title: 'WB', runState: 'paused' },
        },
        {
          id: 'cc-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'collab-code', title: 'CC', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes(false);
      const merged = mergeInterviewNodes(existing, incoming);
      expect(merged).toHaveLength(2);
    });

    it('does not duplicate host-op kinds that already exist', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'room-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'interview-room', title: 'Room', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const merged = mergeInterviewNodes(existing, incoming);
      const kinds = merged.map((n) => n.data.kind);
      expect(kinds.filter((k) => k === 'interview-room')).toHaveLength(1);
      expect(kinds).not.toContain('interview-session');
      expect(kinds).toContain('interview-evaluation');
    });

    it('does not duplicate evaluation when a legacy scorecard already exists', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'score-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'interview-scorecard', title: 'Scorecard', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const merged = mergeInterviewNodes(existing, incoming);
      const kinds = merged.map((n) => n.data.kind);
      expect(kinds.filter((k) => k === 'interview-scorecard')).toHaveLength(1);
      expect(kinds).not.toContain('interview-evaluation');
      expect(kinds).toContain('interview-session');
    });

    it('folds legacy interview-resume onto the session channel (alias table)', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'resume-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'interview-resume', title: 'Résumé', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const merged = mergeInterviewNodes(existing, incoming);
      const kinds = merged.map((n) => n.data.kind);
      expect(kinds.filter((k) => k === 'interview-resume')).toHaveLength(1);
      expect(kinds).not.toContain('interview-session');
      expect(kinds).toContain('interview-evaluation');
    });

    it('folds legacy interview-coverage onto the evaluation channel (alias table)', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'coverage-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'interview-coverage', title: 'Coverage', runState: 'paused' },
        },
      ];
      const incoming = buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
      const merged = mergeInterviewNodes(existing, incoming);
      const kinds = merged.map((n) => n.data.kind);
      expect(kinds.filter((k) => k === 'interview-coverage')).toHaveLength(1);
      expect(kinds).not.toContain('interview-evaluation');
      expect(kinds).toContain('interview-session');
    });

    it('collapses duplicate channel kinds already present on the board', () => {
      const existing: PanelFlowNode[] = [
        {
          id: 'whiteboard-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'whiteboard', title: 'Board', runState: 'paused' },
        },
        {
          id: 'whiteboard-2',
          type: 'panel',
          position: { x: 0, y: 80 },
          data: {
            kind: 'whiteboard',
            title: 'Board',
            runState: 'paused',
            subDoc: {
              nodeId: 'whiteboard-2',
              kind: 'whiteboard',
              rev: 3,
              payload: { strokes: [1] },
            },
          },
        },
        {
          id: 'collab-code-1',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'collab-code', title: 'Code', runState: 'paused' },
        },
      ];
      const merged = mergeInterviewNodes(existing, []);
      expect(merged.filter((n) => n.data.kind === 'whiteboard')).toHaveLength(1);
      expect(merged.find((n) => n.data.kind === 'whiteboard')?.id).toBe('whiteboard-2');
      expect(merged.filter((n) => n.data.kind === 'collab-code')).toHaveLength(1);
    });
  });

  describe('dedupeConsoleChannelNodes', () => {
    it('prefers the stable kind id when content scores tie', () => {
      const nodes: PanelFlowNode[] = [
        {
          id: 'whiteboard-old',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'whiteboard', title: 'Board', runState: 'paused' },
        },
        {
          id: 'whiteboard',
          type: 'panel',
          position: { x: 0, y: 0 },
          data: { kind: 'whiteboard', title: 'Board', runState: 'paused' },
        },
      ];
      const deduped = dedupeConsoleChannelNodes(nodes);
      expect(deduped).toHaveLength(1);
      expect(deduped[0]!.id).toBe('whiteboard');
    });
  });
});
