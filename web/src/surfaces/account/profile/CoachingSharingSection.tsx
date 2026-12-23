import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2Icon,
  FileLock2Icon,
  Loader2Icon,
  RefreshCwIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from 'lucide-react';
import type { EligibleEducator, LearnerSharingGrant, CoachingScope } from '@linearbits/shared';
import { Button } from '@/components/shared/formControls';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import {
  getCoachingShares,
  getEligibleEducators,
  removeCoachingShare,
  saveCoachingShare,
} from '@/platform/api/coachingApi';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { CardHeader, IconChip } from '@/components/shared/profileUi';

const SCOPES: Array<{
  id: CoachingScope;
  label: string;
  description: string;
}> = [
  { id: 'progress', label: 'Progress', description: 'Completed activities and weak-skill totals' },
  {
    id: 'assessments',
    label: 'Assessments',
    description: 'Checkpoint scores and pass status',
  },
  { id: 'reviews', label: 'Reviews', description: 'Review backlog and scheduled-review evidence' },
  {
    id: 'assignments',
    label: 'Assignments',
    description: 'Let this coach assign published activities and see their status',
  },
  {
    id: 'notes',
    label: 'Coaching notes',
    description: 'Let this coach write private notes visible only to that coach',
  },
];

const SCOPE_LABEL_BY_ID = new Map(SCOPES.map((entry) => [entry.id, entry.label]));

function sameScopes(left: CoachingScope[], right: CoachingScope[]): boolean {
  if (left.length !== right.length) return false;
  const sortedRight = [...right].sort();
  return [...left].sort().every((scope, index) => scope === sortedRight[index]);
}

/**
 * A signed-in Free account gets the Pro prompt instead of this section: granting
 * is Pro-only. Shares made while on Pro keep working after a downgrade, so the
 * prompt still lists them with a revoke button. Guests and Pro accounts see the
 * section as before.
 */
export function CoachingSharingSection() {
  const access = usePersonalizationAccess();
  if (!access.needsSignIn && !access.planUnresolved && !access.canMark) {
    return (
      <div className="space-y-3">
        <PremiumFeatureUpsell
          feature="personalization"
          title="Share your learning with a coach with Pro"
          lede="Choosing which coaches can see your progress, notes and assignments is part of Pro."
        />
        <ExistingCoachingShares />
      </div>
    );
  }
  return <CoachingSharingSectionBody />;
}

function ExistingCoachingShares() {
  const { userId, identityEpoch } = useAuth();
  const [shares, setShares] = useState<LearnerSharingGrant[]>([]);
  // A failed read is not "no coaches": access granted on Pro may still be live.
  const [readFailed, setReadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setShares([]);
    setReadFailed(false);
    void getCoachingShares().then((next) => {
      if (cancelled) return;
      setShares(next ?? []);
      setReadFailed(next == null);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, identityEpoch, reloadKey]);

  if (readFailed) {
    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-[var(--pf-radius-ctl)] border border-bad/30 bg-bad/10 p-3.5 text-bad',
          chromeText.sm,
        )}
      >
        <span>
          Sharing settings could not be verified. Existing coach access may still be active. Retry
          to review or revoke it.
        </span>
        <Button variant="ghost" size="xs" onClick={() => setReloadKey((key) => key + 1)}>
          <RefreshCwIcon className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  if (shares.length === 0) return null;

  const revoke = async (educatorId: string) => {
    setBusyId(educatorId);
    setError('');
    try {
      const result = await removeCoachingShare(educatorId);
      if (!result.ok) {
        setError(humanizeRequestError(result, 'Could not update sharing. Please try again.'));
        return;
      }
      setShares((current) => current.filter((share) => share.educatorId !== educatorId));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pf-card">
      <CardHeader icon={UserRoundIcon} title="Coaches who can still see your learning" />
      {error ? (
        <p role="alert" className={cn('mt-1 text-bad', chromeText.xs)}>
          {error}
        </p>
      ) : null}
      <ul className="pf-card__body divide-y divide-edge">
        {shares.map((share) => (
          <li
            key={share.educatorId}
            className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
          >
            <span className="text-sm text-ink">
              {share.educatorName?.trim() || 'Former coach'}
              <span className={cn('ml-2 text-ink3', chromeText.xs)}>
                {share.scopes.map((scope) => SCOPE_LABEL_BY_ID.get(scope) ?? scope).join(', ')}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busyId !== null}
              onClick={() => void revoke(share.educatorId)}
            >
              <FileLock2Icon className="h-3.5 w-3.5" />
              Revoke all access
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CoachingSharingSectionBody() {
  const { userId, isAnonymous, loading: authLoading, identityEpoch } = useAuth();
  const accountId = !authLoading && userId && !isAnonymous ? userId : null;
  const audienceKey = accountId ? JSON.stringify([accountId, identityEpoch]) : null;
  const [educators, setEducators] = useState<EligibleEducator[]>([]);
  const [shares, setShares] = useState<LearnerSharingGrant[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CoachingScope[]>>({});
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const loadRequestId = useRef(0);
  const activeMutationRef = useRef<{ audience: string } | null>(null);
  const pendingDraftsRef = useRef<{
    audience: string;
    drafts: Record<string, CoachingScope[]>;
  } | null>(null);
  const audienceKeyRef = useRef(audienceKey);
  audienceKeyRef.current = audienceKey;
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const sharesRef = useRef(shares);
  sharesRef.current = shares;

  const load = useCallback(
    async (signal?: AbortSignal, keepUnsavedExcept?: string) => {
      const requestId = ++loadRequestId.current;
      if (!accountId || !audienceKey) {
        pendingDraftsRef.current = null;
        setEducators([]);
        setShares([]);
        setDrafts({});
        setLoadedFor(null);
        setError('Sign in free to manage who can see your learning evidence.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      const [nextEducators, nextShares] = await Promise.all([
        getEligibleEducators(),
        getCoachingShares(),
      ]);
      if (signal?.aborted || requestId !== loadRequestId.current) return;
      // Shares are the privacy source of truth — only fail hard when that read
      // fails. A missing educators list is an empty coaches state, not an alarm.
      if (!nextShares) {
        setEducators([]);
        setShares([]);
        setDrafts({});
        setError(
          'Sharing settings could not be verified. Existing coach access may still be active. Retry to review or revoke it.',
        );
        setLoadedFor(audienceKey);
        setLoading(false);
        return;
      }
      const listed = nextEducators ?? [];
      const listedIds = new Set(listed.map((educator) => educator.id));
      const orphanGrants = nextShares.filter((share) => !listedIds.has(share.educatorId));
      const educators = [
        ...listed,
        ...orphanGrants.map((share) => ({
          id: share.educatorId,
          displayName: share.educatorName?.trim() || 'Former coach',
        })),
      ];
      // A reload after saving one coach keeps the unsaved choices for the
      // others: it used to reset every card to the server, so ticking two
      // coaches and saving one silently dropped the other's edits.
      const previousScopes = (educatorId: string) =>
        sharesRef.current.find((share) => share.educatorId === educatorId)?.scopes ?? [];
      const unsaved = (educatorId: string) => {
        if (keepUnsavedExcept === undefined || educatorId === keepUnsavedExcept) return null;
        const draft = draftsRef.current[educatorId];
        return draft && !sameScopes(draft, previousScopes(educatorId)) ? draft : null;
      };
      setEducators(educators);
      setShares(nextShares);
      const nextDrafts: Record<string, CoachingScope[]> = Object.fromEntries(
        educators.map((educator) => [
          educator.id,
          unsaved(educator.id) ??
            nextShares.find((share) => share.educatorId === educator.id)?.scopes ??
            [],
        ]),
      );
      const pendingDrafts =
        pendingDraftsRef.current?.audience === audienceKey
          ? pendingDraftsRef.current.drafts
          : undefined;
      if (pendingDrafts) {
        for (const educator of educators) {
          const pending = pendingDrafts[educator.id];
          if (pending) nextDrafts[educator.id] = pending;
        }
      }
      if (nextEducators && pendingDraftsRef.current?.audience === audienceKey) {
        pendingDraftsRef.current = null;
      }
      setDrafts(nextDrafts);
      setError(
        nextEducators
          ? ''
          : 'Eligible coaches could not be loaded. Existing sharing grants are shown; retry to review all coaches.',
      );
      setLoadedFor(audienceKey);
      setLoading(false);
    },
    [accountId, audienceKey],
  );

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    if (pendingDraftsRef.current?.audience !== audienceKey) pendingDraftsRef.current = null;
    setBusyId(null);
    void load(controller.signal);
    return () => controller.abort();
  }, [authLoading, audienceKey, load]);

  const audienceLoaded = loadedFor === audienceKey;
  const visibleEducators = audienceLoaded ? educators : [];
  const visibleShares = audienceLoaded ? shares : [];
  const viewLoading = authLoading || Boolean(accountId && (!audienceLoaded || loading));
  const viewError =
    !authLoading && !accountId
      ? 'Sign in free to manage who can see your learning evidence.'
      : audienceLoaded
        ? error
        : '';

  const activeShareByEducator = useMemo(
    () => new Map((audienceLoaded ? shares : []).map((share) => [share.educatorId, share])),
    [audienceLoaded, shares],
  );

  const toggleScope = (educatorId: string, scope: CoachingScope) => {
    if (activeMutationRef.current?.audience === audienceKey) return;
    setDrafts((current) => {
      const scopes = current[educatorId] ?? [];
      return {
        ...current,
        [educatorId]: scopes.includes(scope)
          ? scopes.filter((candidate) => candidate !== scope)
          : [...scopes, scope],
      };
    });
  };

  const mutate = async (
    educatorId: string,
    request: () => ReturnType<typeof saveCoachingShare>,
  ) => {
    const actionAudience = audienceKey;
    if (!actionAudience || activeMutationRef.current?.audience === actionAudience) return;
    const token = { audience: actionAudience };
    activeMutationRef.current = token;
    const preserveDrafts: Record<string, CoachingScope[]> = {};
    for (const [id, scopes] of Object.entries(drafts)) {
      if (id === educatorId) continue;
      const saved = shares.find((share) => share.educatorId === id)?.scopes ?? [];
      if (scopes.length !== saved.length || scopes.some((scope) => !saved.includes(scope))) {
        preserveDrafts[id] = scopes;
      }
    }
    setBusyId(educatorId);
    setError('');
    try {
      const result = await request();
      if (audienceKeyRef.current !== actionAudience) return;
      if (!result.ok) {
        setError(humanizeRequestError(result, 'Could not update sharing. Please try again.'));
        return;
      }
      if (Object.keys(preserveDrafts).length > 0) {
        pendingDraftsRef.current = { audience: actionAudience, drafts: preserveDrafts };
      }
      await load(undefined, educatorId);
    } finally {
      if (activeMutationRef.current === token) activeMutationRef.current = null;
      if (audienceKeyRef.current === actionAudience) setBusyId(null);
    }
  };

  const save = async (educatorId: string) => {
    const scopes = drafts[educatorId] ?? [];
    if (scopes.length === 0) return;
    await mutate(educatorId, () => saveCoachingShare(educatorId, scopes));
  };

  const revoke = async (educatorId: string) => {
    await mutate(educatorId, () => removeCoachingShare(educatorId));
  };

  return (
    <div className="space-y-4">
      <div className="pf-card">
        <CardHeader
          icon={ShieldCheckIcon}
          title="You control coaching access"
          description="Nothing is shared by default. Choose what each coach may see or do. Your source code, mistakes, personal notes, and reflections are never shared."
          actions={
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void load()}
              disabled={viewLoading}
              className="active:scale-95 touch-manipulation transition-transform"
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', viewLoading && 'animate-spin')} />
              Refresh
            </Button>
          }
        />
      </div>

      {viewError ? (
        <div
          role="alert"
          className={cn(
            'rounded-[var(--pf-radius-ctl)] border border-bad/30 bg-bad/10 p-3.5 text-bad',
            chromeText.sm,
          )}
        >
          <p>{viewError}</p>
          {!accountId ? (
            <Button
              type="button"
              size="xs"
              className="mt-2 active:scale-95 touch-manipulation transition-transform"
              onClick={() => openAuthDialog({ tab: 'signup', source: 'coaching-sharing' })}
            >
              Sign in free
            </Button>
          ) : null}
        </div>
      ) : null}

      {!authLoading && !accountId ? (
        <div aria-hidden="true" className="pf-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="pf-subhead">Granular evidence scopes you control</span>
            <span className="pf-pill" data-tone="muted">
              Private by default
            </span>
          </div>
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2.5">
            {SCOPES.slice(0, 3).map((scope) => (
              <div key={scope.id} className="pf-inset">
                <p className="text-xs font-semibold text-ink">{scope.label}</p>
                <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-ink3">
                  {scope.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {viewLoading ? (
        <div role="status" className="pf-card flex items-center gap-2.5 text-ink3">
          <Loader2Icon className="h-4 w-4 animate-spin text-[var(--ph,var(--accent))]" />
          <span className={chromeText.sm}>Loading privacy settings…</span>
        </div>
      ) : null}

      {!viewLoading && !viewError && visibleEducators.length === 0 && visibleShares.length === 0 ? (
        <div className="pf-empty">
          <IconChip icon={FileLock2Icon} size="lg" />
          <p className={cn('max-w-sm text-ink3', chromeText.sm)}>
            No eligible coaches are available. Your evidence remains private.
          </p>
        </div>
      ) : null}

      {!viewLoading
        ? visibleEducators.map((educator) => {
            const active = activeShareByEducator.get(educator.id)?.scopes ?? [];
            const draft = drafts[educator.id] ?? [];
            const changed = !sameScopes(active, draft);
            const isShared = active.length > 0;
            return (
              <article
                key={educator.id}
                className="pf-card min-w-0 [overflow-wrap:anywhere]"
                aria-label={educator.displayName}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
                    <IconChip icon={UserRoundIcon} />
                    <div>
                      <p className="pf-card__title">{educator.displayName}</p>
                      <p className="text-xs text-ink3">
                        {/* Raw scope ids ("assessments") were printed at the
                            learner; SCOPE_LABEL_BY_ID holds the labels. */}
                        {isShared
                          ? `Shared: ${active
                              .map((scope) => SCOPE_LABEL_BY_ID.get(scope) ?? scope)
                              .join(', ')}`
                          : 'Private'}
                      </p>
                    </div>
                  </div>
                  {isShared ? (
                    <span className="pf-pill" data-tone="good">
                      <CheckCircle2Icon className="h-3 w-3" />
                      Active
                    </span>
                  ) : (
                    <span className="pf-pill" data-tone="muted">
                      <FileLock2Icon className="h-3 w-3" />
                      Not shared
                    </span>
                  )}
                </div>
                <fieldset className="mt-4 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2.5">
                  <legend className="sr-only">Coaching access for {educator.displayName}</legend>
                  {SCOPES.map((scope) => (
                    <label
                      key={scope.id}
                      className={cn(
                        'group flex min-w-0 cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors duration-150 touch-manipulation',
                        draft.includes(scope.id)
                          ? 'border-[var(--ph-line)] bg-[var(--ph-soft)]'
                          : 'border-edge bg-panel hover:border-[var(--ph-line)]',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={draft.includes(scope.id)}
                        disabled={busyId === educator.id}
                        onChange={() => toggleScope(educator.id, scope.id)}
                        className="pf-check mt-0.5"
                      />
                      <span>
                        <span className="block text-xs font-semibold text-ink">{scope.label}</span>
                        <span className={cn('mt-0.5 block leading-4 text-ink3', chromeText.xs)}>
                          {scope.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p className="mt-3 text-xs tabular-nums text-ink3" aria-live="polite">
                  {changed && isShared && draft.length === 0
                    ? 'Choose Revoke all access to stop sharing with this coach.'
                    : `${draft.length} of ${SCOPES.length} selected`}
                </p>
                <div className="pf-card__foot !justify-start">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyId !== null || draft.length === 0 || !changed}
                    onClick={() => void save(educator.id)}
                    className="active:scale-95 touch-manipulation transition-transform shadow-theme-xs"
                  >
                    {busyId === educator.id ? (
                      <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheckIcon className="h-3.5 w-3.5" />
                    )}
                    {isShared ? 'Save access' : 'Share selected access'}
                  </Button>
                  {isShared ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId !== null}
                      onClick={() => void revoke(educator.id)}
                      className="active:scale-95 touch-manipulation transition-transform"
                    >
                      <FileLock2Icon className="h-3.5 w-3.5" />
                      Revoke all access
                    </Button>
                  ) : null}
                  {changed ? <span className="pf-dirty ml-auto">Unsaved changes</span> : null}
                </div>
              </article>
            );
          })
        : null}
    </div>
  );
}
