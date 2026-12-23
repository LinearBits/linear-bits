import { useEffect, useRef } from 'react';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useCanvasHostActivity } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { candidateActivityLabel } from '@/surfaces/collaboration/collab/protocol/candidateActivityProtocol';
import { isCandidateRole } from '@/surfaces/collaboration/collab/protocol/subdocPermissions';
import { useRoomSessionPublish } from '@/surfaces/collaboration/collab/sync/useRoomSessionPublish';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { recordCandidateInteraction } from '@/surfaces/career/interview/console/sessionTimeline';
import {
  applyJobTextToDraft,
  looksLikeJobText,
} from '@/surfaces/career/interview/console/prepAutofill';
import { useStudioField } from '@/surfaces/career/interview/console/studioStore';
import { requestInterviewPanel } from './ideaInterviewPanels';
import { useRoomBoardPersistence } from './useRoomBoardPersistence';

/**
 * Fill the Setup card from a pasted job post, say what went wrong, and bring
 * the card that received the result into view (Plan when only questions came).
 */
function autofillPrepFromJobText(text: string): void {
  const result = applyJobTextToDraft(text);
  if (!result.ok && result.reason) {
    window.dispatchEvent(
      new CustomEvent('studio-prep-autofill-warning', { detail: { reason: result.reason } }),
    );
  }
  if (result.applied.length > 0 || !result.ok) requestInterviewPanel('setup');
  else if (result.suggested.length > 0) requestInterviewPanel('plan');
}

/**
 * The interview room's side effects that do not belong to any one card: the
 * host publishes the session envelope and saves the board into the session,
 * candidates joining, leaving and working
 * become timeline beats, and a job post pasted on the board during prep fills
 * the Setup card instead of becoming a sticky.
 */
export function useInterviewRoomEffects({ studyBoard }: { studyBoard: boolean }): void {
  const runtime = useAppRuntime();
  useRoomSessionPublish();
  useRoomBoardPersistence();
  const collab = useCanvasCollab();
  const { hostCandidateActivity } = useCanvasHostActivity();
  const debriefMode = useStudioField('debriefMode');
  const practiceMode = useStudioField('practiceMode');
  const hosting = collab.isCollaborating && collab.isHost && !studyBoard;
  const prepping = !collab.isCollaborating && !studyBoard && !debriefMode && !practiceMode;

  const candidates = () =>
    new Map(
      collab.players
        .filter((player) => isCandidateRole(player.role))
        .map((player) => [player.id, player.name?.trim() || 'Candidate'] as const),
    );
  const rosterSig = [...candidates()]
    .map(([id, name]) => `${id}:${name}`)
    .sort()
    .join('|');
  const previousRef = useRef(candidates());
  const wasHostingRef = useRef(false);
  useEffect(() => {
    const current = candidates();
    if (hosting) {
      // Hosting just began (or the host reloaded mid-interview): whoever is
      // already in the room joined too.
      const previous = wasHostingRef.current ? previousRef.current : new Map<string, string>();
      for (const [id, name] of current) {
        if (!previous.has(id)) {
          recordCandidateInteraction(
            `${name} joined the interview`,
            {
              dedupeKey: `candidate-join:${id}`,
              dedupeMs: 0,
            },
            runtime,
          );
        }
      }
      for (const [id, name] of previous) {
        if (!current.has(id)) {
          recordCandidateInteraction(
            `${name} left the interview`,
            {
              dedupeKey: `candidate-left:${id}`,
              dedupeMs: 0,
            },
            runtime,
          );
        }
      }
    }
    wasHostingRef.current = hosting;
    previousRef.current = current;
    // Keyed on the roster's content, not the players array's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterSig, hosting]);

  const seenActivityRef = useRef(new Set<string>());
  useEffect(() => {
    if (!hosting) {
      seenActivityRef.current.clear();
      return;
    }
    const visible = new Set<string>();
    for (const activity of hostCandidateActivity) {
      visible.add(activity.id);
      if (seenActivityRef.current.has(activity.id)) continue;
      recordCandidateInteraction(
        candidateActivityLabel(activity),
        {
          ...(activity.nodeId ? { panelId: activity.nodeId } : {}),
          dedupeKey: `${activity.peerId}:${activity.kind}:${activity.nodeId ?? ''}`,
        },
        runtime,
      );
    }
    seenActivityRef.current = visible;
  }, [hosting, hostCandidateActivity, runtime]);

  // Capture phase: the board's own paste (text → sticky) must not see a job post.
  useEffect(() => {
    if (!prepping) return;
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!looksLikeJobText(text)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      autofillPrepFromJobText(text);
    };
    window.addEventListener('paste', onPaste, true);
    return () => window.removeEventListener('paste', onPaste, true);
  }, [prepping]);
}
