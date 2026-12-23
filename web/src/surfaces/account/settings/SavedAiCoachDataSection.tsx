import { useLayoutEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { HistoryIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { cn } from '@/lib/utils/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import { CardHeader } from '@/components/shared/profileUi';
import { deleteLearningAiHistory } from '@/platform/api/learningAi';
import { useAuthOptional } from '@/platform/session/authContext';
import { clearCoachHighlightsForAccount } from '@/store/user-prefs/coachHighlights';
import { publishAiCoachHistoryDeletion } from '@/store/study/aiCoachHistoryEvents';

export function SavedAiCoachDataSection() {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const accountId =
    auth && !auth.loading && !auth.authUnavailable && !auth.isAnonymous && !auth.impersonating
      ? (auth.profile?.id ?? auth.userId ?? '')
      : '';
  const audience = accountId ? JSON.stringify([accountId, auth?.identityEpoch ?? null]) : '';
  const visit = useRef({ audience, generation: 0 });
  if (visit.current.audience !== audience) {
    visit.current = { audience, generation: visit.current.generation + 1 };
  }
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState(false);
  const priorAudience = useRef(audience);
  useLayoutEffect(() => {
    if (priorAudience.current === audience) return;
    priorAudience.current = audience;
    setConfirming(false);
    setDeleting(false);
    setError('');
    setDeleted(false);
  }, [audience]);

  const deleteAll = async () => {
    if (!accountId || !confirming || deleting) return;
    const generation = visit.current.generation;
    setDeleting(true);
    setError('');
    try {
      await deleteLearningAiHistory();
      clearCoachHighlightsForAccount(accountId, runtime);
      publishAiCoachHistoryDeletion({ accountId });
      if (!active.current || generation !== visit.current.generation) return;
      setConfirming(false);
      setDeleted(true);
    } catch {
      if (!active.current || generation !== visit.current.generation) return;
      setError('Saved answers could not be deleted. Please try again.');
    } finally {
      if (active.current && generation === visit.current.generation) setDeleting(false);
    }
  };

  if (!accountId) return null;
  const quietBtn = cn(
    'inline-flex items-center gap-1.5 rounded-[var(--pf-radius-ctl)] border border-edge bg-panel px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-[var(--ph-line)] hover:bg-panel2 disabled:opacity-50',
    focusRing,
  );
  return (
    <div className="profile-app">
      <section className="pf-card" aria-label="Saved AI Coach data" aria-busy={deleting}>
        <CardHeader
          icon={HistoryIcon}
          title="Saved AI Coach answers"
          description="Delete saved Coach answers from your account and Coach highlights in this browser. Your manual circles and learning progress stay."
        />
        {confirming ? (
          <Admonition
            type="destructive"
            layout="vertical"
            role="region"
            className="mt-4"
            title="Delete every saved AI Coach answer for this account?"
            actions={
              <>
                <button
                  tabIndex={deleting ? -1 : 0}
                  type="button"
                  className={quietBtn}
                  disabled={deleting}
                  onClick={() => {
                    setConfirming(false);
                    setError('');
                  }}
                >
                  Cancel
                </button>
                <button
                  tabIndex={deleting ? -1 : 0}
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[var(--pf-radius-ctl)] border border-bad/40 bg-bad/10 px-3 py-1.5 text-xs font-semibold text-bad transition hover:bg-bad/20 disabled:opacity-50',
                    focusRing,
                  )}
                  disabled={deleting}
                  onClick={() => void deleteAll()}
                >
                  {deleting ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Trash2Icon className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Confirm deletion
                </button>
              </>
            }
          />
        ) : (
          <button
            tabIndex={0}
            type="button"
            className={cn(quietBtn, 'mt-4')}
            onClick={() => {
              setConfirming(true);
              setDeleted(false);
              setError('');
            }}
          >
            <Trash2Icon className="h-3.5 w-3.5" aria-hidden />
            Delete saved answers
          </button>
        )}
        {error ? (
          <Admonition
            type="destructive"
            layout="vertical"
            role="alert"
            className="mt-3"
            description={error}
          />
        ) : null}
        {deleted ? (
          <Admonition
            type="success"
            layout="vertical"
            role="status"
            className="mt-3"
            description="Saved AI Coach answers deleted."
          />
        ) : null}
      </section>
    </div>
  );
}
