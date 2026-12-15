import { useMemo } from 'react';
import type { InterviewSettings, SessionRole } from '@/lib/session';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useStudioField } from '@/surfaces/career/interview/console/studioStore';
import { isPersistedInterviewHostRoom } from '@/store/interview/hostRoom';

/** Panels always hidden from candidates regardless of settings. */
const ALWAYS_HIDDEN = new Set([
  'source',
  'interview-session',
  'interview-evaluation',
  'interview-room',
  'interview-timeline',
  'interview-scorecard',
  'interview-export',
  'interview-recap',
  // Setup cards are host-only by definition (also removed at room start).
  'prep-brief',
  'prep-loop',
  'prep-agenda',
  'prep-questions',
  'prep-defaults',
]);

/** Panels hidden when hideHints is enabled. */
const HINT_PANELS = new Set(['hints', 'pattern', 'glossary', 'ext-course-workbench-panel']);

/** Panels hidden when hideSolutions is enabled. */
const SOLUTION_PANELS = new Set(['copy', 'cheat', 'cheatsheet', 'complexity']);

/**
 * Studio surfaces built on the reference solution (Code Studio, assemble and
 * recall, Run's reference peek and Ghost, the book's walkthrough, Solution
 * blueprints, the Inspector's replay of the reference run, brute vs optimal),
 * hidden with the solution panels. The workbench keeps its problem prompt: see
 * PanelNodeBody.
 */
const SOLUTION_STUDIO_PANELS = new Set([
  'code',
  'scratch',
  'workbench',
  'build',
  'run',
  'overview',
  'design-mermaid',
  'diff',
  'bruteforce-compare',
]);

/** Host-only channels muted for candidates in Stage Mode. */
const STAGE_HIDDEN = new Set([
  'notes',
  'interview-session',
  'interview-evaluation',
  'interview-room',
  'interview-timeline',
  'interview-scorecard',
  'interview-export',
  'interview-recap',
]);

export type InterviewVisibility = 'visible' | 'hidden';

type InterviewRole = SessionRole | 'player' | null;

/**
 * Least privilege: only the host sees host-only channels. Guests, players,
 * spectators (anyone past the room's capacity lands in the gallery) and a peer
 * whose seat is not known yet are all treated as candidates.
 */
function isCandidateRole(role: InterviewRole): boolean {
  return role !== 'host';
}

/**
 * The relay names the seat only on `welcome`. Until then, the browser that
 * started or resumed this interview recorded itself as the room's host, so it
 * keeps its own panels while the socket connects.
 */
function resolveInterviewRole(role: InterviewRole, room: string | null | undefined): InterviewRole {
  if (role != null) return role;
  return isPersistedInterviewHostRoom(room) ? 'host' : null;
}

/**
 * Gate panel visibility during interview sessions. Returns `'hidden'` for
 * reference panels when the local peer is not the host of an interview room,
 * respecting the host's `hideHints` and `hideSolutions` toggles.
 * Stage Mode and Debrief further restrict candidate surfaces.
 */
export function interviewPanelVisibility(
  panelKind: string,
  sessionKind: 'solo' | 'collab' | 'interview',
  role: InterviewRole,
  interview?: InterviewSettings,
  opts?: { stageMode?: boolean; debriefMode?: boolean },
): InterviewVisibility {
  if (sessionKind !== 'interview') return 'visible';
  // The host sees every panel, in Stage Mode and Debrief too; layout handles focus.
  if (!isCandidateRole(role)) return 'visible';

  if (ALWAYS_HIDDEN.has(panelKind)) return 'hidden';
  if (opts?.stageMode && STAGE_HIDDEN.has(panelKind)) return 'hidden';
  if (opts?.debriefMode && STAGE_HIDDEN.has(panelKind)) return 'hidden';

  const hideHints = interview?.hideHints !== false;
  const hideSolutions = interview?.hideSolutions !== false;

  // The merged "Reference" panel (pattern ⊃ cheatsheet + hints) gates each section
  // in its own body (Pattern/Hints on hideHints, Cheat sheet on hideSolutions), so
  // the whole panel is hidden only when BOTH categories are suppressed — otherwise
  // the surviving section would be dropped with it, or a solution would leak.
  if (panelKind === 'pattern') return hideHints && hideSolutions ? 'hidden' : 'visible';

  if (hideHints && HINT_PANELS.has(panelKind)) return 'hidden';
  if (hideSolutions && (SOLUTION_PANELS.has(panelKind) || SOLUTION_STUDIO_PANELS.has(panelKind))) {
    return 'hidden';
  }

  return 'visible';
}

/**
 * Raw hint/solution suppression for the merged Reference panel's per-section
 * gating. Both false unless the local peer is a candidate in an interview room
 * with the corresponding host toggle on.
 */
export function useReferenceGating(): { hideHints: boolean; hideSolutions: boolean } {
  const collab = useCanvasCollabOptional();
  return useMemo(() => {
    const session = collab?.session ?? { kind: 'solo' as const };
    const role = resolveInterviewRole(collab?.role ?? null, collab?.room);
    if (session.kind !== 'interview' || !isCandidateRole(role)) {
      return { hideHints: false, hideSolutions: false };
    }
    const interview = session.interview;
    return {
      hideHints: interview?.hideHints !== false,
      hideSolutions: interview?.hideSolutions !== false,
    };
  }, [collab?.session, collab?.role, collab?.room]);
}

export function useInterviewVisibility(panelKind: string): InterviewVisibility {
  const collab = useCanvasCollabOptional();
  const studio = {
    stageMode: useStudioField('stageMode'),
    debriefMode: useStudioField('debriefMode'),
  };
  return useMemo(() => {
    const session = collab?.session ?? { kind: 'solo' as const };
    return interviewPanelVisibility(
      panelKind,
      session.kind,
      resolveInterviewRole(collab?.role ?? null, collab?.room),
      session.interview,
      { stageMode: studio.stageMode, debriefMode: studio.debriefMode },
    );
  }, [
    collab?.session,
    collab?.role,
    collab?.room,
    panelKind,
    studio.stageMode,
    studio.debriefMode,
  ]);
}
