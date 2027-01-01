import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckIcon,
  CopyIcon,
  LayoutGridIcon,
  PlusIcon,
  RadioIcon,
  SparklesIcon,
} from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { countLabel } from '@/lib/utils/plural';
import { isImeComposing } from '@/lib/utils/keyboard';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { calendlyEventTypesQuery } from '@/platform/api/queries/calendlyQueries';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import type { LearnTabId } from '../tabs/useLearnTab';

function useBookingLink() {
  const auth = useAuthOptional();
  const hasAccount = !auth?.loading && !!auth?.userId && !auth.isAnonymous;
  const result = useAccountQuery(hasAccount ? calendlyEventTypesQuery : null);
  if (auth?.loading) return { token: undefined, status: 'Checking account…' };
  if (!hasAccount) return { token: null, status: 'Sign in required' };
  if (result.isPending) return { token: undefined, status: 'Checking link…' };
  if (result.isError || !result.data) return { token: null, status: 'Availability unknown' };
  const token = result.data.find(
    (et) => et.linkEnabled && et.status === 'active' && et.publicToken,
  )?.publicToken;
  return { token: token || null, status: token ? 'Booking link active' : 'No active link' };
}

export interface EcosystemPulseRowProps {
  onSelectTab: (tab: LearnTabId) => void;
  onCreateStudyBoard?: ((title: string) => boolean | void) | undefined;
  liveRoomCount?: number | undefined;
  roomCount?: number | undefined;
  upcomingBookingCount?: number | undefined;
  eligibleCertCount?: number | undefined;
  claimedCertCount?: number | undefined;
  /** Shown under the board title when creation was refused. */
  createError?: string | null | undefined;
}

export const EcosystemPulseRow = memo(function EcosystemPulseRow({
  onSelectTab,
  onCreateStudyBoard,
  liveRoomCount = 0,
  roomCount = 0,
  upcomingBookingCount = 0,
  eligibleCertCount = 0,
  claimedCertCount = 0,
  createError = null,
}: EcosystemPulseRowProps) {
  const { copied, copy } = useCopyFeedback(2000);
  const [boardPromptOpen, setBoardPromptOpen] = useState(false);
  const [boardTitle, setBoardTitle] = useState('');
  // Locked controls ask for the plan instead of starting what it holds.
  const boardPlan = useFeaturePlanPrompt('canvas', 'pulse-new-board');
  const bookingPlan = useFeaturePlanPrompt('scheduling', 'pulse-booking-link');
  const boardLocked = boardPlan.locked;
  const bookingLocked = bookingPlan.locked;

  // Closing the prompt unmounts the field under the keyboard; the New Board
  // button comes back in the same render and takes focus from it.
  const newBoardRef = useRef<HTMLButtonElement>(null);
  const refocusNewBoard = useRef(false);
  useEffect(() => {
    if (boardPromptOpen || !refocusNewBoard.current) return;
    refocusNewBoard.current = false;
    newBoardRef.current?.focus();
  }, [boardPromptOpen]);

  const handleCreateBoard = useCallback(() => {
    if (!boardPromptOpen) {
      setBoardPromptOpen(true);
      return;
    }
    const finalTitle = boardTitle.trim() || 'New Study Board';
    if (onCreateStudyBoard?.(finalTitle) === false) return;
    refocusNewBoard.current = true;
    setBoardPromptOpen(false);
    setBoardTitle('');
  }, [boardPromptOpen, boardTitle, onCreateStudyBoard]);

  const { token: bookingToken, status: bookingStatus } = useBookingLink();
  const handleCopyBookingLink = useCallback(() => {
    if (bookingLocked) {
      bookingPlan.prompt();
      return;
    }
    // Nothing live to share: the scheduling tab is where a link gets made.
    if (!bookingToken) {
      onSelectTab('scheduling');
      return;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = getAppBasePath() || '';
    const bookingUrl = `${origin}${base}/book/${bookingToken}`;
    void copy(bookingUrl);
  }, [bookingLocked, bookingPlan, bookingToken, copy, onSelectTab]);

  return (
    <section
      className="ecosystem-pulse-row w-full my-4"
      aria-label="Integrated workspace pulse: Collaboration, Scheduling, and Certifications"
    >
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Card 1: Collaboration & Study Boards */}
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-edge bg-panel p-4 shadow-sm transition-colors hover:border-border-control-hover">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  <LayoutGridIcon className="h-4 w-4" />
                </span>
                <span>Collaboration</span>
              </span>
              {liveRoomCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-good/15 px-2 py-0.5 text-2xs font-semibold text-good">
                  <RadioIcon className="h-2.5 w-2.5 animate-pulse" />
                  <span>{liveRoomCount} live now</span>
                </span>
              ) : (
                <span className="rounded-full bg-panel2 px-2 py-0.5 text-2xs font-medium text-ink3">
                  {roomCount > 0 ? countLabel(roomCount, 'room') : 'Ready to start'}
                </span>
              )}
            </div>

            <p className="text-xs text-ink3 leading-relaxed">
              Shared study boards, live peer coding, and planning poker canvas for interview
              practice.
            </p>

            {boardPromptOpen ? (
              <div className="flex items-center gap-1.5 pt-1">
                <label htmlFor="pulse-new-board-title" className="sr-only">
                  Board title
                </label>
                <input
                  id="pulse-new-board-title"
                  type="text"
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  placeholder="Board title (e.g. Graph BFS)"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isImeComposing(e)) handleCreateBoard();
                    if (e.key === 'Escape' && !isImeComposing(e)) {
                      refocusNewBoard.current = true;
                      setBoardPromptOpen(false);
                    }
                  }}
                  className="h-7 w-full rounded-md border border-edge bg-bg px-2 text-xs text-ink placeholder:text-ink3 focus:border-accent focus:outline-none"
                />
                <button
                  tabIndex={0}
                  type="button"
                  onClick={handleCreateBoard}
                  className="h-7 shrink-0 rounded-md border-0 bg-primary-solid px-2.5 text-xs font-semibold text-primary-solid-foreground shadow-[var(--button-shadow-raised)] transition-colors hover:bg-primary-solid-hover"
                >
                  Create
                </button>
              </div>
            ) : null}
            {boardPromptOpen && createError ? (
              <p role="alert" className="pt-1 text-xs text-bad">
                {createError}
              </p>
            ) : null}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-edge/40 pt-3">
            {!boardPromptOpen && onCreateStudyBoard && (
              <button
                tabIndex={0}
                ref={newBoardRef}
                type="button"
                onClick={() => (boardLocked ? boardPlan.prompt() : setBoardPromptOpen(true))}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent/80"
              >
                <ProLockGlyph locked={boardLocked}>
                  <PlusIcon className="h-3.5 w-3.5" />
                </ProLockGlyph>
                <span>
                  New Board
                  {boardLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                </span>
              </button>
            )}
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectTab('collaboration')}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink3 transition-colors hover:text-ink ml-auto"
            >
              <span>View all</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: Interview Scheduling */}
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-edge bg-panel p-4 shadow-sm transition-colors hover:border-border-control-hover">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-good/10 text-good">
                  <CalendarClockIcon className="h-4 w-4" />
                </span>
                <span>Scheduling</span>
              </span>
              {upcomingBookingCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-2xs font-semibold text-accent">
                  <CalendarCheckIcon className="h-2.5 w-2.5" />
                  <span>{upcomingBookingCount} booked</span>
                </span>
              ) : (
                <span className="rounded-full bg-panel2 px-2 py-0.5 text-2xs font-medium text-ink3">
                  {bookingStatus}
                </span>
              )}
            </div>

            <p className="text-xs text-ink3 leading-relaxed">
              Share your booking link for mock interviews, coaching reviews, and peer practice
              sessions.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-edge/40 pt-3">
            <button
              tabIndex={bookingToken === undefined ? -1 : 0}
              type="button"
              onClick={handleCopyBookingLink}
              disabled={bookingToken === undefined}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink transition-colors hover:text-accent disabled:opacity-50"
              title={
                bookingToken === null
                  ? 'Create a booking link to share'
                  : 'Copy your public booking link'
              }
            >
              {copied ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-good" />
                  <span className="text-good font-semibold">Link Copied!</span>
                </>
              ) : bookingToken === null ? (
                <>
                  <ProLockGlyph locked={bookingLocked}>
                    <PlusIcon className="h-3.5 w-3.5 text-ink3" />
                  </ProLockGlyph>
                  <span>
                    Set Up Booking Link
                    {bookingLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                  </span>
                </>
              ) : (
                <>
                  <ProLockGlyph locked={bookingLocked}>
                    <CopyIcon className="h-3.5 w-3.5 text-ink3" />
                  </ProLockGlyph>
                  <span>
                    Copy Booking Link
                    {bookingLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                  </span>
                </>
              )}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectTab('scheduling')}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink3 transition-colors hover:text-ink"
            >
              <span>Manage</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 3: Track Certifications */}
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-edge bg-panel p-4 shadow-sm transition-colors hover:border-border-control-hover sm:col-span-2 lg:col-span-1">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-edge bg-panel2 text-warn">
                  <BadgeCheckIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Certifications</span>
              </span>
              {eligibleCertCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded bg-warn/15 px-2 py-0.5 text-xs font-semibold text-warn">
                  <SparklesIcon className="h-3 w-3" aria-hidden="true" />
                  <span>{eligibleCertCount} ready to claim</span>
                </span>
              ) : claimedCertCount > 0 ? (
                <span className="rounded bg-panel2 px-2 py-0.5 text-xs font-medium text-ink3">
                  {claimedCertCount} claimed
                </span>
              ) : (
                <span className="rounded bg-panel2 px-2 py-0.5 text-xs font-medium text-ink3">
                  Tracks in progress
                </span>
              )}
            </div>

            <p className="text-xs text-ink3 leading-relaxed">
              Cryptographically verified credentials awarded for mastering data structures &
              algorithms tracks.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-edge/40 pt-3">
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectTab('certifications')}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent/80"
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>{eligibleCertCount > 0 ? 'Claim Award' : 'View Tracks'}</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectTab('certifications')}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink3 transition-colors hover:text-ink"
            >
              <span>Explore</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
