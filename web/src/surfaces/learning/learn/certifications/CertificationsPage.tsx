import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AwardIcon, CrownIcon, ShieldCheckIcon } from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { breadcrumbNode, itemListNode, learningResourceNode, webPageNode } from '@/lib/seo';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useLearnerCertificates } from './useLearnerCertificates';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { CERTIFICATIONS_PROMISE } from '@/lib/seo/site';
import {
  TRACK_FILTERS,
  filterCounts,
  matchesFilter,
  trackState,
  type TrackFilter,
} from './certificationInsights';
import { completionPercent } from '@/lib/utils/completionPercent';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { CertificationCard, Ladder } from './CertificationCard';
import { Spotlight, CompareTable, HowItWorks } from './CertificationSections';
import './certifications.css';

export function CertificationsPage({ embedded = false }: { embedded?: boolean } = {}) {
  useSeoRoute(
    'learn-certifications',
    ({ origin, route }) => [
      webPageNode(origin, {
        path: route.path,
        name: route.title,
        description: route.description,
        breadcrumb: [{ name: 'Certifications', path: route.path }],
      }),
      breadcrumbNode(origin, route.path, [{ name: 'Certifications', path: route.path }]),
      learningResourceNode(origin, {
        path: route.path,
        name: 'LinearBits Certifications',
        description: route.description,
        teaches:
          'Data structures and algorithms mastery, memory retention, spaced review, and coding consistency',
        accessibleForFree: true,
      }),
      itemListNode(
        origin,
        route.path,
        'Algorithm Mastery Certifications',
        CERTIFICATION_RULES.map((cert) => ({
          name: cert.title,
          description: cert.description,
        })),
      ),
    ],
    undefined,
    { enabled: !embedded },
  );
  useAppHeader({ title: 'Certifications', enabled: !embedded });

  const {
    signedIn,
    statuses,
    claimedById,
    claimedKnown,
    claimedPhase,
    standingFailed,
    claimedCount,
    eligibleCount,
    onClaimed,
    reload,
    reloadStanding,
  } = useLearnerCertificates();
  const attestationEnabled = useFeatureFlag('run_attestation');
  const { canMark: hasProgressPlan } = usePersonalizationAccess();
  const params = new URLSearchParams(useAppSearch());
  const [localFilter, setLocalFilter] = useState<TrackFilter>('all');
  const filter = embedded
    ? localFilter
    : (TRACK_FILTERS.find(({ id }) => id === params.get('trackStatus'))?.id ?? 'all');
  const setFilter = useCallback(
    (next: TrackFilter) => {
      if (embedded) {
        setLocalFilter(next);
        return;
      }
      const url = new URL(window.location.href);
      if (next === 'all') url.searchParams.delete('trackStatus');
      else url.searchParams.set('trackStatus', next);
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    },
    [embedded],
  );
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'ladder' | 'progress'>('ladder');
  const filterTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const handleFilterKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const idx = TRACK_FILTERS.findIndex((option) => option.id === filter);
    if (idx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % TRACK_FILTERS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + TRACK_FILTERS.length) % TRACK_FILTERS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = TRACK_FILTERS.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const target = TRACK_FILTERS[nextIdx];
    if (!target) return;
    setFilter(target.id);
    filterTabRefs.current[nextIdx]?.focus();
  };
  // The guest pitch asks for sign-in; an account only hears what it still lacks.
  const lede = !signedIn
    ? CERTIFICATIONS_PROMISE
    : hasProgressPlan
      ? 'Practice every track, meet each requirement, and claim a shareable DSA award.'
      : 'Practice every track free. Pro saves your progress to your account and includes verified awards.';

  // 100% only when every track is claimed or claimable: an average of 99.97%
  // rounded up beside a locked award.
  const ladderPct = statuses.every((s) => claimedById[s.id] || s.eligible)
    ? statuses.length > 0
      ? 100
      : 0
    : completionPercent(
        statuses.reduce((sum, s) => sum + (claimedById[s.id] ? 1 : s.completion), 0),
        statuses.length,
      );
  const spotlight =
    statuses.find((s) => !claimedById[s.id] && s.eligible) ??
    statuses.find((s) => !s.revoked && !claimedById[s.id]) ??
    null;
  const nextId = spotlight?.id ?? null;
  const matches = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return statuses;
    return statuses.filter((status) =>
      [status.title, status.description, ...status.statuses.map(({ label }) => label)].some(
        (value) => value.toLowerCase().includes(search),
      ),
    );
  }, [query, statuses]);
  const counts = useMemo(() => filterCounts(matches, claimedById), [claimedById, matches]);
  const visible = matches.filter((s) => matchesFilter(trackState(s, claimedById), filter));
  if (sort === 'progress') {
    const progress = (s: (typeof visible)[number]) => (claimedById[s.id] ? 1 : s.completion);
    visible.sort((a, b) => progress(b) - progress(a));
  }
  // Show all tracks before scrolling if the target card is filtered out.
  const [jumpTarget, setJumpTarget] = useState<{ id: string } | null>(null);
  const jumpToTrack = useCallback(
    (id: string) => {
      if (!visible.some((status) => status.id === id)) {
        setFilter('all');
        setQuery('');
      }
      setJumpTarget({ id });
    },
    [visible, setFilter],
  );
  useEffect(() => {
    if (!jumpTarget) return;
    const target = document.getElementById(`track-${jumpTarget.id}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setJumpTarget(null);
  }, [jumpTarget]);
  const metRequirements = statuses.reduce(
    (sum, s) => sum + s.statuses.filter((r) => r.met || claimedById[s.id]).length,
    0,
  );
  const totalRequirements = statuses.reduce((sum, s) => sum + s.statuses.length, 0);

  return (
    <div className="cert-hub bg-studio">
      <WorkspacePageHeader
        containerSize="large"
        icon={<AwardIcon className="h-4 w-4" aria-hidden />}
        title="Certifications"
        subtitle={
          !signedIn
            ? 'Complete tracks free; sign in to claim awards.'
            : hasProgressPlan
              ? 'Meet track requirements to claim awards.'
              : 'Practice free; Pro unlocks verified awards.'
        }
        actions={
          !signedIn ? (
            <button
              tabIndex={0}
              type="button"
              className="cert-card__cta cert-hub__hero-cta"
              onClick={() => openAuthDialog({ tab: 'signup', source: 'certifications-hero' })}
            >
              <ShieldCheckIcon className="h-4 w-4" aria-hidden />
              Sign in to earn certificates
            </button>
          ) : null
        }
      />
      <div className="cert-hub__inner">
        <p role="status" className="cert-hub__notice">
          {attestationEnabled
            ? lede
            : `${lede} Signed awards need trusted-run verification, which is not enabled on this server yet.`}
        </p>
        <div className="cert-hub__panel" {...tourAnchor(TOUR_ANCHORS.certificationsProgress)}>
          <div className="cert-hub__ladder" aria-label="Ladder progress">
            <div className="cert-hub__ladder-head">
              <span className="cert-hub__ladder-label">Overall progress</span>
              <span className="cert-hub__ladder-value">{ladderPct}%</span>
            </div>
            <div className="cert-hub__ladder-track">
              <div className="cert-hub__ladder-fill" style={{ width: `${ladderPct}%` }} />
            </div>
          </div>
          <dl className="cert-hub__stats">
            <div className="cert-hub__stat">
              <dt>Claimed</dt>
              <dd>
                {claimedCount}
                <span className="cert-hub__stat-of">/{statuses.length}</span>
              </dd>
            </div>
            <div className="cert-hub__stat">
              <dt>Ready</dt>
              <dd>{eligibleCount}</dd>
            </div>
            <div className="cert-hub__stat">
              <dt>Met</dt>
              <dd>
                {metRequirements}
                <span className="cert-hub__stat-of">/{totalRequirements}</span>
              </dd>
            </div>
            <div className="cert-hub__stat">
              <dt>Rules</dt>
              <dd>v{statuses[0]?.version ?? '—'}</dd>
            </div>
          </dl>
          <Ladder
            statuses={statuses}
            claimedById={claimedById}
            nextId={nextId}
            onJump={jumpToTrack}
          />
        </div>

        {claimedPhase === 'error' ? (
          <p role="status" className="cert-hub__notice">
            We could not load your claimed awards, so this ladder may read low.
            <button tabIndex={0} type="button" onClick={reload} className="cert-hub__notice-action">
              Retry
            </button>
          </p>
        ) : null}
        {standingFailed ? (
          <p role="status" className="cert-hub__notice">
            We could not load your verified progress.
            <button
              tabIndex={0}
              type="button"
              onClick={reloadStanding}
              className="cert-hub__notice-action"
            >
              Retry verified progress
            </button>
          </p>
        ) : null}

        {spotlight ? (
          <Spotlight
            status={spotlight}
            state={trackState(spotlight, claimedById)}
            claimedKnown={claimedKnown}
            onJump={jumpToTrack}
          />
        ) : claimedCount === statuses.length ? (
          <section className="cert-spotlight cert-spotlight--done">
            <p className="cert-spotlight__eyebrow">
              <CrownIcon className="h-3.5 w-3.5" aria-hidden />
              Ladder complete
            </p>
            <h2 className="cert-spotlight__title">Every track is claimed.</h2>
            <p className="cert-spotlight__desc">
              Share your awards from the cards below. New rule versions will appear here first.
            </p>
          </section>
        ) : null}

        <section className="cert-tracks" aria-labelledby="cert-tracks-title">
          <div
            className="cert-section__head cert-section__head--row"
            {...tourAnchor(TOUR_ANCHORS.certificationsTracks)}
          >
            <div>
              <h2 id="cert-tracks-title" className="cert-section__title">
                Tracks
              </h2>
              <p className="cert-section__desc">
                Three rungs over solves, courses, streaks and reviews. Every requirement must be
                met.
              </p>
            </div>
            <div className="cert-track-controls">
              <input
                id="certifications-search"
                name="certifications-search"
                type="search"
                aria-label="Search tracks and requirements"
                placeholder="Search tracks and requirements"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <select
                id="certifications-sort"
                name="certifications-sort"
                aria-label="Sort tracks"
                value={sort}
                onChange={(event) => setSort(event.target.value as typeof sort)}
              >
                <option value="ladder">Ladder order</option>
                <option value="progress">Most progress</option>
              </select>
            </div>
            <div
              className="cert-filter"
              role="tablist"
              aria-label="Filter tracks"
              onKeyDown={handleFilterKeyDown}
            >
              {TRACK_FILTERS.map((option, idx) => (
                <button
                  key={option.id}
                  ref={(node) => {
                    filterTabRefs.current[idx] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={filter === option.id}
                  tabIndex={filter === option.id ? 0 : -1}
                  className="cert-filter__tab"
                  onClick={() => setFilter(option.id)}
                >
                  {option.label}
                  <span className="cert-filter__count">{counts[option.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="cert-tracks__empty">
              Nothing here yet.{' '}
              <button
                tabIndex={0}
                type="button"
                className="cert-hub__notice-action"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                Show all tracks
              </button>
            </p>
          ) : (
            <div className="cert-hub__grid">
              {visible.map((status) => (
                <CertificationCard
                  key={status.id}
                  status={status}
                  state={trackState(status, claimedById)}
                  signedIn={signedIn}
                  claimedKnown={claimedKnown}
                  claimedFailed={claimedPhase === 'error'}
                  claimedCredential={claimedKnown ? claimedById[status.id] : undefined}
                  attestationEnabled={attestationEnabled}
                  isNext={status.id === nextId}
                  onClaimed={onClaimed}
                />
              ))}
            </div>
          )}
        </section>

        <CompareTable statuses={statuses} claimedById={claimedById} />
        <HowItWorks attestationEnabled={attestationEnabled} />

        <p className="cert-hub__foot">
          {attestationEnabled
            ? 'Sign in to check verified progress. Share links open a public verify page anyone can check.'
            : 'Claiming a signed award is available when trusted-run verification is enabled.'}
        </p>
      </div>
    </div>
  );
}
