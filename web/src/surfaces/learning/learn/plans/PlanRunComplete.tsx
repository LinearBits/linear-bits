import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlusIcon,
  CheckCircle2Icon,
  LockIcon,
  LogInIcon,
  PrinterIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import { ConfettiBurst } from '@linearbits/code-puzzle/assemble/gameUi';
import { useToast } from '@/shell/ToastProvider';
import { useCatalog } from '@/content/catalogLive';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { chromeText } from '@/shell/chromeUi';
import { MockAssessmentStartButton } from '@/surfaces/career/interview/practice/MockAssessmentStartButton';
import {
  authorizePremiumLearningOperation,
  premiumOperationRefusalMessage,
} from '@/platform/api/learningApi';
import { usePremiumActionIntentHandler } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePlan } from './PlanContext';
import {
  PrintablePacksNotice,
  usePrintablePacksAccess,
  usePrintWithheldIds,
} from './printablePacksAccess';
import { usePlanItemsAccess } from './planState/usePlanItemsAccess';
import { formatPlanRunElapsed } from './planRunAdvance';
import type { PlanPrintKind } from './planPrint';
import { usePlanPrint } from './usePlanPrint';

export function PlanRunComplete({
  open,
  elapsedMs,
  onExit,
  onRestart,
}: {
  open: boolean;
  /** Captured when the ritual opened so clearing `runStartedAt` cannot blank the stat. */
  elapsedMs: number | null;
  onExit: () => void;
  onRestart: () => void;
}) {
  const { activePlan, itemIds, completedCount } = usePlan();
  const { catalog } = useCatalog();
  const { push } = useToast();
  const { enterPlans } = useWorkspaceNavigation();
  const printablePacks = usePrintablePacksAccess();
  const { printing, reserve } = usePlanPrint();
  const { lockedCount, signInUnlocks } = usePlanItemsAccess(itemIds);
  const dialogRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, dialogRef, {
    onEscape: onExit,
    initialFocusSelector: '[data-plan-complete-primary]',
  });

  const items = useMemo(
    () =>
      itemIds.flatMap((id) => {
        const item = catalog.getItem(id);
        return item ? [item] : [];
      }),
    [catalog, itemIds],
  );
  const withheldIds = usePrintWithheldIds(items);

  // A double click used to authorize twice and open two print tabs: `printing`
  // only flips once the authorize round trip has come back.
  const pendingRef = useRef(false);
  const [authorizing, setAuthorizing] = useState(false);
  const mountedRef = useRef(false);
  const requestGeneration = useRef(0);
  const planId = activePlan?.id;
  const planTitle = activePlan?.title;
  const planNotes = activePlan?.notes;
  const itemKey = JSON.stringify(itemIds);
  useLayoutEffect(() => {
    requestGeneration.current += 1;
  }, [
    open,
    planId,
    planTitle,
    planNotes,
    itemKey,
    printablePacks.allowed,
    printablePacks.viewerKey,
  ]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handlePrint = useCallback(
    async (kind: PlanPrintKind) => {
      if (!open || !printablePacks.allowed || !activePlan || pendingRef.current) return;
      if (items.length === 0) {
        push('Add at least one problem before printing a study pack.', 'bad');
        return;
      }
      // Opened inside the click: after the authorize round trip the gesture is
      // gone and pop-up blockers refuse the window.
      const popup = reserve();
      if (!popup) return;
      let printed = false;
      pendingRef.current = true;
      setAuthorizing(true);
      const generation = requestGeneration.current;
      const isCurrent = () => mountedRef.current && requestGeneration.current === generation;
      try {
        const authorization = await authorizePremiumLearningOperation(
          'printable-packs',
          activePlan.id,
        );
        // Closed, a different plan, or another viewer: the old booklet must not print.
        if (!isCurrent()) return;
        if (!authorization.ok || authorization.data?.authorized !== true) {
          push(premiumOperationRefusalMessage('printable-packs', authorization), 'bad');
          return;
        }
        popup.print(kind, {
          title: activePlan.title,
          notes: activePlan.notes,
          items,
          withheldIds,
        });
        printed = true;
      } catch {
        if (isCurrent()) {
          push('Printable packs could not be authorized. Refresh your plan and try again.', 'bad');
        }
      } finally {
        if (!printed) popup.cancel();
        pendingRef.current = false;
        if (mountedRef.current) setAuthorizing(false);
      }
    },
    [activePlan, items, open, printablePacks.allowed, push, reserve, withheldIds],
  );

  usePremiumActionIntentHandler(
    useCallback(
      (intent) => {
        if (
          intent.kind !== 'printable-pack' ||
          intent.planId !== activePlan?.id ||
          !open ||
          !printablePacks.allowed ||
          items.length === 0 ||
          printing !== null
        ) {
          return false;
        }
        void handlePrint(intent.pack);
        return true;
      },
      [activePlan?.id, handlePrint, items.length, open, printablePacks.allowed, printing],
    ),
  );

  if (!open || !activePlan) return null;

  const handleNextSession = () => {
    onExit();
    enterPlans();
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,100)] flex items-center justify-center bg-bg/70 p-4 backdrop-blur-md"
      onClick={onExit}
      role="presentation"
    >
      <div
        ref={dialogRef}
        // Capped and scrollable: the ritual grows a row and a button when the
        // plan still holds locked steps, and an uncapped panel taller than the
        // viewport was clipping its own heading off the top of the screen.
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-edge bg-panel/95 p-6 shadow-theme-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-run-complete-title"
        aria-describedby="plan-run-complete-description"
      >
        <ConfettiBurst count={22} />

        <button
          tabIndex={0}
          type="button"
          onClick={onExit}
          className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-lg border border-edge text-ink3 transition hover:bg-panel2 hover:text-ink"
          aria-label="Exit run"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>

        <div className="relative z-10">
          <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-good/15 text-good">
            <CheckCircle2Icon className="h-5 w-5" />
          </div>
          <h3 id="plan-run-complete-title" className="mb-1 font-semibold text-ink">
            {lockedCount > 0 ? 'Run complete' : 'Plan complete'}
          </h3>
          <p id="plan-run-complete-description" className={cn('mb-4 text-ink3', chromeText.sm)}>
            {lockedCount > 0
              ? `You finished every problem you can open in ${activePlan.title}.`
              : `You finished every problem in ${activePlan.title}.`}
          </p>

          <div className="mb-4 flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between rounded-lg bg-panel2 px-3 py-1.5">
              <span className={cn('text-ink3', chromeText.xs)}>Problems done</span>
              <span className="text-sm font-semibold tabular-nums text-ink">
                {completedCount}/{itemIds.length}
              </span>
            </div>
            {lockedCount > 0 && (
              <div
                className="flex items-baseline justify-between rounded-lg bg-panel2 px-3 py-1.5"
                data-testid="plan-complete-locked"
              >
                <span className={cn('text-ink3', chromeText.xs)}>Still locked</span>
                <span className="text-sm font-semibold tabular-nums text-ink">{lockedCount}</span>
              </div>
            )}
            {elapsedMs != null && (
              <div className="flex items-baseline justify-between rounded-lg bg-panel2 px-3 py-1.5">
                <span className={cn('text-ink3', chromeText.xs)}>This run</span>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatPlanRunElapsed(elapsedMs)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {lockedCount > 0 && signInUnlocks ? (
              // The honest next step for a guest: the rest of this plan is
              // already free, it just needs an account. Offering "Restart run"
              // as the only move would send them round the same open problems.
              <button
                tabIndex={0}
                type="button"
                data-plan-complete-primary
                data-testid="plan-complete-signin"
                onClick={() => openAuthDialog({ tab: 'signup', source: 'plan-run-complete' })}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90"
              >
                <LogInIcon className="h-3.5 w-3.5" />
                Sign in free to unlock {lockedCount} more
              </button>
            ) : null}
            <button
              type="button"
              tabIndex={0}
              {...(lockedCount > 0 && signInUnlocks ? {} : { 'data-plan-complete-primary': true })}
              onClick={onRestart}
              className={cn(
                'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold shadow-theme-sm transition hover:opacity-90',
                lockedCount > 0 && signInUnlocks
                  ? 'border border-edge text-ink3 hover:bg-panel2 hover:text-ink'
                  : 'bg-accent text-[var(--accent-contrast)]',
              )}
            >
              <RotateCcwIcon className="h-3.5 w-3.5" />
              Restart run
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={onExit}
              className="inline-flex min-h-9 items-center justify-center rounded-xl border border-edge px-4 text-sm font-medium text-ink3 transition hover:bg-panel2 hover:text-ink"
            >
              Exit run
            </button>
          </div>

          {lockedCount > 0 && !signInUnlocks ? (
            <p className={cn('mt-3 flex items-start gap-1.5 text-ink3', chromeText.xs)}>
              <LockIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              {`${countLabel(lockedCount, 'problem')} in this session still locked.`}
            </p>
          ) : null}

          <div className="mt-4 grid gap-2 border-t border-edge pt-4">
            {printablePacks.allowed ? (
              <button
                tabIndex={0}
                type="button"
                disabled={printing !== null || authorizing || items.length === 0}
                onClick={() => void handlePrint('problems')}
                className="inline-flex items-center gap-2 rounded-lg border border-edge px-3 py-2 text-left text-sm font-medium text-ink3 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink disabled:opacity-40"
              >
                <PrinterIcon className="h-3.5 w-3.5 shrink-0" />
                Print practice booklet
              </button>
            ) : printablePacks.loading || !printablePacks.resolved ? (
              <div
                className="min-h-10"
                data-testid="printable-packs-gate-loading"
                aria-hidden="true"
              />
            ) : (
              <PrintablePacksNotice
                source="plan-run-complete-print"
                intent={{ kind: 'printable-pack', planId: activePlan.id, pack: 'problems' }}
              />
            )}
            <MockAssessmentStartButton
              planId={activePlan.id}
              planTitle={activePlan.title}
              itemIds={itemIds}
            />
            <button
              tabIndex={0}
              type="button"
              onClick={handleNextSession}
              className="inline-flex items-center gap-2 rounded-lg border border-edge px-3 py-2 text-left text-sm font-medium text-ink3 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink"
            >
              <CalendarPlusIcon className="h-3.5 w-3.5 shrink-0" />
              Build next session
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
