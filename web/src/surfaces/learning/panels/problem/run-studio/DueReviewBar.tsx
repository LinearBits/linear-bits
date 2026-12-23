import { useContext, useEffect, useRef, useState } from 'react';
import { Rating } from 'ts-fsrs';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getLiveCatalog } from '@/content/catalogStore';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { memoryRoomsHashBody } from '@/lib/navigation/memoryRoomsRoute';
import { useAuthOptional } from '@/platform/session/authContext';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { gradeDueReviewRating, srsSnapshot } from '@/store/persistence/srs';
import { useSyncActive } from '@/store/persistence/sync/syncSession';
import { useMemorizationAllowed } from '@/store/study/memorizationGate';
import { schedulableSrsCards } from '@/store/study/reviewCatalog';
import { continueReviewSession, useActiveReview } from '@/store/study/reviewSession';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

const GRADES = [
  { label: 'Again', rating: Rating.Again },
  { label: 'Hard', rating: Rating.Hard },
  { label: 'Good', rating: Rating.Good },
  { label: 'Easy', rating: Rating.Easy },
] as const;

export function DueReviewBar({
  itemId,
  onRevealAnswer,
}: {
  itemId: string;
  onRevealAnswer: () => void;
}) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const ownerId = auth?.userId ?? '';
  const entitlement = useMemorizationEntitlement();
  const syncActive = useSyncActive();
  const memorizationAllowed = useMemorizationAllowed();
  const canGrade = syncActive && memorizationAllowed;
  const active = useActiveReview(ownerId);
  const navigation = useContext(WorkspaceNavigationContext);
  const [revealed, setRevealed] = useState(false);
  const [grading, setGrading] = useState<Rating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);

  // A grade is a server round-trip. By the time it answers the learner may
  // have moved to another problem (or account), and what happens next — the
  // jump to the next card, the "complete" note, an error — belongs to the
  // card they graded, not to the page they are on now.
  const shownRef = useRef({ itemId, ownerId, mounted: true });
  shownRef.current = { itemId, ownerId, mounted: true };
  useEffect(() => {
    // Set here too: a Strict Mode remount runs the cleanup below, then this.
    shownRef.current = { ...shownRef.current, mounted: true };
    return () => {
      shownRef.current = { ...shownRef.current, mounted: false };
    };
  }, []);

  useEffect(() => {
    setRevealed(false);
    setGrading(null);
    setError(null);
    setComplete(false);
  }, [itemId]);

  if (!entitlement.resolved || !entitlement.allowed || !ownerId) return null;
  if (!active || active.currentId !== itemId) {
    return complete ? (
      <div
        className="mx-3 mt-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-ink"
        role="status"
      >
        Review session complete.
      </div>
    ) : null;
  }

  const grade = async (rating: Rating) => {
    if (grading !== null || !canGrade) return;
    const gradedItemId = itemId;
    const gradedOwnerId = ownerId;
    const stillOnCard = () =>
      shownRef.current.mounted &&
      shownRef.current.itemId === gradedItemId &&
      shownRef.current.ownerId === gradedOwnerId;
    setGrading(rating);
    setError(null);
    const result = await gradeDueReviewRating(gradedItemId, rating, runtime);
    if (!result.ok) {
      if (!stillOnCard()) return;
      setError(
        result.status === 429
          ? result.error
          : `${humanizeRequestError(
              result,
              'Review grading failed. Your current card and draft are unchanged.',
            )} Retry when ready.`,
      );
      setGrading(null);
      return;
    }
    // Another account's session is not this grade's to advance.
    if (shownRef.current.ownerId !== gradedOwnerId) return;
    // The run holds catalog item ids (it was started from the schedulable deck):
    // reconcile against that deck, or a card saved under a legacy id reads as not due.
    // The persisted run still moves past the graded card when the learner has
    // left it, so the next card's bar shows where they now are.
    const next = continueReviewSession(
      schedulableSrsCards(srsSnapshot().cards, getLiveCatalog(runtime)),
      gradedOwnerId,
    );
    if (!stillOnCard()) return;
    setGrading(null);
    if (next) {
      if (!navigation) {
        setError('Could not open the next review. Refresh and continue from Reviews.');
        return;
      }
      navigation.openProblem(next, { stage: 'run' });
      return;
    }
    setComplete(true);
  };

  return (
    <section
      className="mx-3 mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel2/80 px-3 py-2 text-xs text-ink"
      aria-label="Due review"
    >
      <strong>
        Review {active.done + 1} of {active.total}
      </strong>
      {!revealed ? (
        <button
          tabIndex={0}
          type="button"
          className="rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-contrast"
          onClick={() => {
            onRevealAnswer();
            setRevealed(true);
          }}
        >
          Reveal answer
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Grade recall">
          {GRADES.map((gradeOption) => (
            <button
              tabIndex={0}
              key={gradeOption.label}
              type="button"
              className="rounded-md border border-edge bg-panel px-2.5 py-1.5 font-semibold hover:border-accent"
              disabled={grading !== null || !canGrade}
              onClick={() => void grade(gradeOption.rating)}
            >
              {grading === gradeOption.rating ? 'Saving…' : gradeOption.label}
            </button>
          ))}
        </div>
      )}
      {hasMemoryRoomSpecIdentity(itemId, getLiveCatalog(runtime).getItem(itemId)?.pluginId) ? (
        // The room and the problem share this FSRS card: a full rebuild in the
        // room grades the same review.
        <a
          className="ml-auto font-semibold text-accent hover:underline"
          href={`${buildAppUrl('learn-memory')}/rooms#${memoryRoomsHashBody({ problemId: itemId, view: 'room' })}`}
          onClick={(event) => {
            if (!navigation || event.metaKey || event.ctrlKey || event.shiftKey || event.button) {
              return;
            }
            event.preventDefault();
            navigation.enterMemoryRooms(itemId);
          }}
        >
          Walk this room
        </a>
      ) : null}
      {revealed && !canGrade ? (
        <span className="basis-full text-ink3" role="status">
          Getting your reviews ready…
        </span>
      ) : null}
      {error ? (
        <span className="basis-full text-danger" role="alert">
          {error}
        </span>
      ) : null}
    </section>
  );
}
