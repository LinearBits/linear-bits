import { useId, useRef, useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  memoryDistrict,
  problemRoomLine,
  requireProblemRoom,
  type MemoryProblemRoomId,
} from '@/lib/memory/memoryLanguage';
import type { BigOCityGuideId } from '@/lib/memory/bigOCityCastSummary';
import {
  CERTIFICATION_RULES,
  requirementTarget,
  type CertificationDefinition,
} from '@/store/persistence/certifications';
import './memoryHouseShowcase.css';

type ShowcaseCandidateDef = Readonly<{
  id: string;
  name: string;
  handle: string;
  initials: string;
  /** What they are preparing for — no company or level, so a sample never reads as a testimonial. */
  focus: string;
  roomsMastered: number;
  recallTime: string;
  streak: number;
  /** Districts by guide; names come from the memory-language registry. */
  districtGuides: readonly BigOCityGuideId[];
  /** Problem whose painting the portfolio features. */
  featuredRoomId: MemoryProblemRoomId;
}>;

export type ShowcaseCandidate = ShowcaseCandidateDef &
  Readonly<{
    /** The highest real certification these sample numbers would reach. */
    certification: string;
    districts: readonly string[];
    featuredRoom: Readonly<{ title: string; invariant: string }>;
  }>;

const SHOWCASE_CANDIDATE_DEFS: readonly ShowcaseCandidateDef[] = [
  {
    id: 'sarah-chen',
    name: 'Sarah Chen',
    handle: 'schen_dev',
    initials: 'SC',
    focus: 'Preparing for infrastructure interviews',
    roomsMastered: 120,
    recallTime: '1m 24s avg',
    streak: 28,
    districtGuides: ['link', 'bitty', 'dex', 'h'],
    featuredRoomId: 'two-sum-sorted',
  },
  {
    id: 'david-lin',
    name: 'David Lin',
    handle: 'david_algo',
    initials: 'DL',
    focus: 'Preparing for search and ranking interviews',
    roomsMastered: 260,
    recallTime: '1m 45s avg',
    streak: 34,
    districtGuides: ['dex', 'leo', 'bitty'],
    featuredRoomId: 'imp-0-08-topological-sort-with-dfs',
  },
  {
    id: 'elena-rostova',
    name: 'Elena Rostova',
    handle: 'elena_r',
    initials: 'ER',
    focus: 'Preparing for payments backend interviews',
    roomsMastered: 31,
    recallTime: '1m 38s avg',
    streak: 14,
    districtGuides: ['ness', 'tya', 'link'],
    featuredRoomId: 'lru-cache-core',
  },
];

function requirementCount(
  rule: CertificationDefinition,
  kind: 'problems_solved' | 'day_streak',
): number {
  const requirement = rule.requirements.find((entry) => entry.kind === kind);
  return requirement ? requirementTarget(requirement) : 0;
}

/** The highest certification whose solve and streak bars these numbers clear. */
export function sampleCertification(roomsMastered: number, streak: number): string {
  const reached = CERTIFICATION_RULES.filter(
    (rule) =>
      roomsMastered >= requirementCount(rule, 'problems_solved') &&
      streak >= requirementCount(rule, 'day_streak'),
  );
  return reached.at(-1)?.title ?? 'Working toward DSA Foundations';
}

export const SHOWCASE_CANDIDATES: readonly ShowcaseCandidate[] = SHOWCASE_CANDIDATE_DEFS.map(
  (def) => {
    const room = requireProblemRoom(def.featuredRoomId);
    return {
      ...def,
      certification: sampleCertification(def.roomsMastered, def.streak),
      districts: def.districtGuides.map((guideId) => memoryDistrict(guideId).district),
      featuredRoom: {
        title: `${room.title} room`,
        invariant: `${problemRoomLine(room)}. ${room.cue}`,
      },
    };
  },
);

export function MemoryHouseShowcasePage() {
  useSeoRoute('showcase');
  const [activeModalCandidate, setActiveModalCandidate] = useState<ShowcaseCandidate | null>(null);
  const modalPanelRef = useRef<HTMLDivElement>(null);
  const modalTitleId = useId();
  useFocusTrap(Boolean(activeModalCandidate), modalPanelRef, {
    onEscape: () => setActiveModalCandidate(null),
  });
  useBodyScrollLock(Boolean(activeModalCandidate));

  return (
    <div className="lb-showcase-container" data-testid="memory-house-showcase-page">
      <div className="lb-showcase-wrap">
        <header className="lb-showcase-header">
          <span className="lb-showcase-badge">Example Recall Portfolios</span>
          <h1 className="lb-showcase-title">BigO City Memory House Showcases</h1>
          <p className="lb-showcase-subtitle">
            What a Memory House portfolio records: rooms rebuilt notes-away, recall time, streak and
            districts. These are illustrative sample profiles, not real candidates or verified
            interview outcomes.
          </p>
        </header>

        <section className="lb-showcase-grid">
          {SHOWCASE_CANDIDATES.map((candidate) => (
            <article key={candidate.id} className="lb-showcase-card">
              <div className="lb-showcase-user-bar">
                <div className="lb-showcase-avatar">{candidate.initials}</div>
                <div className="lb-showcase-user-info">
                  <h2>{candidate.name}</h2>
                  <span className="lb-showcase-offer-tag">{candidate.focus}</span>
                </div>
              </div>

              <div className="lb-showcase-metrics">
                <div className="lb-showcase-metric-item">
                  <span className="lb-showcase-metric-label">Mastered Rooms</span>
                  <span className="lb-showcase-metric-val">{candidate.roomsMastered}</span>
                </div>
                <div className="lb-showcase-metric-item">
                  <span className="lb-showcase-metric-label">Notes-Away Time</span>
                  <span className="lb-showcase-metric-val">{candidate.recallTime}</span>
                </div>
                <div className="lb-showcase-metric-item">
                  <span className="lb-showcase-metric-label">Daily Streak</span>
                  <span className="lb-showcase-metric-val">🔥 {candidate.streak}d</span>
                </div>
                <div className="lb-showcase-metric-item">
                  <span className="lb-showcase-metric-label">Certification</span>
                  <span className="lb-showcase-metric-val">{candidate.certification}</span>
                </div>
              </div>

              <div className="lb-showcase-districts-label">Mastered BigO City Districts:</div>
              <div className="lb-showcase-pills">
                {candidate.districts.map((district) => (
                  <span key={district} className="lb-showcase-pill">
                    {district}
                  </span>
                ))}
              </div>

              <button
                type="button"
                className="lb-showcase-view-btn"
                onClick={() => setActiveModalCandidate(candidate)}
                aria-label={`Inspect ${candidate.name}'s memory room`}
              >
                Inspect Featured Memory Room 👁️
              </button>
            </article>
          ))}
        </section>

        {activeModalCandidate && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.5rem',
              zIndex: 1000,
            }}
            onClick={() => setActiveModalCandidate(null)}
            data-testid="showcase-modal"
          >
            <div
              ref={modalPanelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
              style={{
                background: '#0d121d',
                border: '1px solid #38bdf8',
                borderRadius: '12px',
                padding: '2rem',
                maxWidth: '540px',
                width: '100%',
                color: '#f8fafc',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id={modalTitleId} style={{ margin: '0 0 0.5rem 0', color: '#38bdf8' }}>
                {activeModalCandidate.name}&apos;s Mastered Room
              </h3>
              <p style={{ margin: '0 0 1rem 0', fontWeight: 700 }}>
                {activeModalCandidate.featuredRoom.title}
              </p>
              <div
                style={{
                  background: '#040711',
                  padding: '1rem',
                  borderRadius: '6px',
                  fontStyle: 'italic',
                  color: '#cbd5e1',
                  marginBottom: '1.5rem',
                  borderLeft: '3px solid #38bdf8',
                }}
              >
                &ldquo;{activeModalCandidate.featuredRoom.invariant}&rdquo;
              </div>
              <div style={{ textAlign: 'right' }}>
                <button
                  type="button"
                  onClick={() => setActiveModalCandidate(null)}
                  style={{
                    background: '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    padding: '0.5rem 1rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Close Inspection
                </button>
              </div>
            </div>
          </div>
        )}

        <section className="lb-showcase-recruiter-card">
          <h2 className="lb-showcase-recruiter-title">Hiring Software Engineers?</h2>
          <p className="lb-showcase-recruiter-desc">
            A BigO City Memory House records which patterns a candidate rebuilt notes-away and how
            quickly they recalled them, so the practice behind an answer is visible rather than
            assumed.
          </p>
          <a href="/start?utm_source=showcase_page" className="lb-showcase-cta-btn">
            Build Your Own BigO City Memory House ↗
          </a>
        </section>
      </div>
    </div>
  );
}
