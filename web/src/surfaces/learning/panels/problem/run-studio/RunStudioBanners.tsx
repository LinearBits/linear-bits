import { useContext } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { runEngineFor, type RunDenial } from '@/lib/run';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { CodeRunLockNotice } from '@/surfaces/learning/learn/premium/CodeRunLockNotice';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import {
  OutOfTokensNotice,
  RUN_PLAN_PENDING,
  RUN_PLAN_UNCONFIRMED,
  RunWalletPendingNotice,
} from '@/surfaces/learning/learn/studio/components/runner/runMeter';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import type { PublicActivationFollowup } from './useRunStudioController';

/**
 * Post-solve "Next" link: a real href for new-tab clicks, an in-app open for a
 * plain click. Its own component so the navigation context (route, focus and
 * item state) re-renders only the link, not the whole studio.
 */
function NextProblemLink({ itemId, title }: { itemId: string; title: string }) {
  const navigation = useContext(WorkspaceNavigationContext);
  return (
    <a
      className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 font-medium text-ink transition hover:border-accent/40 hover:text-accent"
      href={`${pagePath('workspace')}?item=${encodeURIComponent(itemId)}&focus=problem`}
      onClick={(event) => {
        if (!navigation || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigation.openProblem(itemId);
      }}
    >
      Next: {title}
    </a>
  );
}

export function RunActivationFollowupBanner({
  activationFollowup,
}: {
  activationFollowup: PublicActivationFollowup | null;
}) {
  const runtime = useAppRuntime();
  if (!activationFollowup) return null;
  return (
    <section
      className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/25 bg-accent/5 px-3 py-2 text-sm"
      aria-label="Your free practice is ready"
      role="status"
    >
      <div className="min-w-0">
        <strong className="text-ink">
          {activationFollowup.reviewScheduled
            ? 'First review scheduled.'
            : activationFollowup.solveSaved
              ? 'Your verified solve is saved.'
              : 'Nice start.'}
        </strong>{' '}
        <span className="text-ink3">Keep building the pattern while it is fresh.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <NextProblemLink
          itemId={activationFollowup.nextItemId}
          title={activationFollowup.nextTitle}
        />
        <button
          tabIndex={0}
          type="button"
          className="rounded-lg bg-accent px-2.5 py-1.5 font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          onClick={() => {
            void import('@/surfaces/learning/learn/plans/data/planTemplatesApi').then(
              ({ requestFreePracticeStart }) => {
                requestFreePracticeStart(runtime);
                pushAppUrl(pagePath('plans'));
              },
              // A failed chunk still takes the learner to Plans.
              () => pushAppUrl(pagePath('plans')),
            );
          }}
        >
          Free Practice Plan
        </button>
      </div>
    </section>
  );
}

export function RunStudioAccessBanners({
  practiceNoticeOpen,
  runLocked,
  denial,
  planUnconfirmed,
  planPending,
  walletPending,
  onDismissDenial,
  lang,
}: {
  practiceNoticeOpen: boolean;
  runLocked: boolean;
  denial: RunDenial | null;
  planUnconfirmed: boolean;
  planPending: boolean;
  walletPending: boolean;
  onDismissDenial: () => void;
  lang: string;
}) {
  const isPiston = runEngineFor(lang) === 'piston';
  return (
    <>
      {practiceNoticeOpen ? (
        <PracticeLockedNotice drill="Running code" className="mx-3 mt-2" />
      ) : null}

      {runLocked ? (
        <CodeRunLockNotice source="run-studio" className="mx-3 mt-2" />
      ) : denial ? (
        <OutOfTokensNotice
          denial={denial}
          label="Running code"
          feature="the Run stage"
          source="run-studio"
          onDismiss={onDismissDenial}
          className="mx-3 mt-2"
        />
      ) : planUnconfirmed && isPiston ? (
        <RunWalletPendingNotice className="mx-3 mt-2" message={RUN_PLAN_UNCONFIRMED} />
      ) : planPending && isPiston ? (
        <RunWalletPendingNotice className="mx-3 mt-2" message={RUN_PLAN_PENDING} />
      ) : walletPending && isPiston ? (
        <RunWalletPendingNotice className="mx-3 mt-2" />
      ) : null}
    </>
  );
}
