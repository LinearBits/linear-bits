import { NotebookPenIcon } from 'lucide-react';
import { useAuthOptional } from '@/platform/session/authContext';
import { readSignedInHint } from '@/store/auth/signedInHint';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { pagePath } from '@/lib/navigation/appRoute';
import { prefetchScratchPad } from './prefetchScratchPad';
import { useScratchCounts } from './useScratchCounts';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

/**
 * My Scratch tile for Practice tools.
 *
 * The CTA opens the learner's personal scratch pad (`/learn/scratch`), which
 * is open on every plan: pads save in this browser, and with the account on Pro.
 */
export function ScratchPadCard() {
  const auth = useAuthOptional();
  const { canSave } = usePersonalizationAccess();
  const nav = useOptionalWorkspaceNavigation();
  const counts = useScratchCounts();
  const accountPending = Boolean(
    auth?.loading || auth?.authUnavailable || (auth && !auth.configured && readSignedInHint()),
  );
  const saved = accountPending ? 0 : counts.saved;
  const tags = accountPending ? 0 : counts.tags;
  const notes = !accountPending && canSave ? counts.notes : 0;
  const empty = saved === 0 && tags === 0 && notes === 0;
  const scratchEnabled = useFeatureFlag('scratch');
  if (!scratchEnabled) return null;

  const open = () => {
    if (nav) nav.enterScratch();
    // Provider-less embeds still deserve a working link.
    else if (typeof location !== 'undefined') location.assign(pagePath('scratch'));
  };

  return (
    <article
      className="plan-study-tools__card plan-study-tools__card--scratch"
      aria-labelledby="my-scratch-card-title"
      onPointerEnter={() => void prefetchScratchPad()}
    >
      <span className="plan-study-tools__icon" aria-hidden="true">
        <NotebookPenIcon />
      </span>
      <div className="plan-study-tools__copy">
        <span className="plan-study-tools__eyebrow">Your study notes</span>
        <h3 id="my-scratch-card-title">My Scratch</h3>
        <p>Bookmarks, tags, and notes in one place.</p>
        <span className="plan-study-tools__detail" aria-busy={accountPending}>
          {accountPending ? (
            <span>Checking your account…</span>
          ) : empty ? (
            <span>Starts empty — save or tag any problem and it lands here.</span>
          ) : (
            <>
              <span className="font-mono tabular-nums">{saved} saved</span>
              <span className="font-mono tabular-nums">{countLabel(tags, 'tag')}</span>
              <span className="font-mono tabular-nums">{countLabel(notes, 'note')}</span>
            </>
          )}
        </span>
      </div>
      <div className="plan-study-tools__action">
        <button tabIndex={0} type="button" onClick={open} onFocus={() => void prefetchScratchPad()}>
          <NotebookPenIcon aria-hidden="true" />
          See My Scratch
        </button>
      </div>
    </article>
  );
}
