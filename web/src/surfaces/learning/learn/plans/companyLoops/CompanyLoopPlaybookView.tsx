import { useMemo, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Compass,
  Flame,
  Landmark,
  Layers,
  Loader2,
  Lock,
  MessageSquareText,
  Play,
  Sparkles,
  Users,
} from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { freeRoomEntryHref } from '@/lib/navigation/walkRoomHref';
import type {
  CompanyInterviewPlaybook,
  CompanyInterviewRound,
  CompanyLoopLevel,
  CompanyRoundKind,
} from '@/platform/api/companyLoopsApi';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import { PREMIUM_CONTENT } from '@/surfaces/learning/learn/premium/premiumFeatures';
import type { PlanTemplateView } from '../data/planTemplatesApi';
import { getCompanyPrepPatterns } from './companyPrepPatterns';
import type { CompanyLoopsController } from './useCompanyLoopsController';
import './company-loops.css';

const LEVEL_TABS: readonly { id: CompanyLoopLevel; label: string; subtitle: string }[] = [
  { id: 'junior', label: 'Intern / New Grad', subtitle: 'L3 · Foundations' },
  { id: 'mid', label: 'Mid-Level SWE', subtitle: 'L4 · Ownership & Scale' },
  { id: 'senior', label: 'Senior & Staff', subtitle: 'L5+ · Architecture & Scope' },
];

const ROUND_KIND_LABEL: Record<CompanyRoundKind, string> = {
  coding: 'Coding & Algorithms',
  fullstack_debug: 'Full-Stack & Debugging',
  system_design: 'System Design',
  architecture: 'Architecture Deep Dive',
  behavioral: 'Behavioral & Leadership',
};

const COURSE_LABELS: Record<string, string> = {
  algorithms: 'Algorithms Course Map',
  design: 'System Design Course Map',
  database: 'SQL & Databases Map',
  'golang-tiny': 'Go (Micro) Map',
  'python-micro-coding': 'Python (Micro) Map',
  'java-micro-coding': 'Java (Micro) Map',
};

function RoundKindIcon({ kind }: { kind: CompanyRoundKind }) {
  switch (kind) {
    case 'coding':
      return <Code2 className="h-3.5 w-3.5" aria-hidden />;
    case 'fullstack_debug':
      return <Flame className="h-3.5 w-3.5" aria-hidden />;
    case 'system_design':
    case 'architecture':
      return <Layers className="h-3.5 w-3.5" aria-hidden />;
    case 'behavioral':
      return <Users className="h-3.5 w-3.5" aria-hidden />;
  }
}

export function CompanyLoopPlaybookView({
  companyId,
  initialLevel,
  controller,
  companyTemplate,
  creatingTemplate,
  onBack,
  onSelectCompany,
  onSelectLevel,
  onNavigateUrl,
  onUseTemplate,
}: {
  companyId: string;
  initialLevel: CompanyLoopLevel;
  controller: CompanyLoopsController;
  companyTemplate: PlanTemplateView | undefined;
  creatingTemplate: string | null;
  onBack: () => void;
  onSelectCompany?: ((companyId: string) => void) | undefined;
  onSelectLevel: (level: CompanyLoopLevel) => void;
  onNavigateUrl?: ((url: string) => boolean | void) | undefined;
  onUseTemplate: (template: PlanTemplateView) => void;
}) {
  const navigateTo = (url: string) => {
    if (typeof onNavigateUrl === 'function') {
      onNavigateUrl(url);
      return;
    }
    pushAppUrl(url);
  };
  const company = getInterviewCompany(companyId);
  const playbook: CompanyInterviewPlaybook | undefined = useMemo(
    () => controller.playbooks.find((pb) => pb.companyId === companyId),
    [controller.playbooks, companyId],
  );
  const savedProgress = controller.progressFor(companyId);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const notesValue = notesDraft ?? savedProgress?.notes ?? '';

  const levelRounds = useMemo(
    () =>
      (playbook?.rounds ?? [])
        .filter((round) => round.level === initialLevel)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [playbook, initialLevel],
  );

  const completedSet = useMemo(
    () => new Set(savedProgress?.completedRoundIds ?? []),
    [savedProgress?.completedRoundIds],
  );

  const completedInLevel = levelRounds.filter((r) => completedSet.has(r.id)).length;
  const totalMinutes = levelRounds.reduce((acc, r) => acc + r.durationMinutes, 0);
  const highCutCount = levelRounds.filter((r) => r.highCut).length;
  const levelLocked = levelRounds.length > 0 && levelRounds.every((r) => r.locked);

  const handleLevelChange = (level: CompanyLoopLevel) => {
    onSelectLevel(level);
    if (level === 'junior' || controller.hasProLoops) {
      controller.setTargetLevel(companyId, level);
    }
  };

  if (controller.loading && !playbook) {
    return (
      <div className="company-loop-shell">
        <div className="company-loop-status" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden />
          Loading interview loop playbook…
        </div>
      </div>
    );
  }

  if (controller.error && !playbook) {
    return (
      <div className="company-loop-shell">
        <div className="company-loop-status" role="alert">
          <p>Couldn&apos;t load the company interview loop playbook right now.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="company-loop-btn" onClick={controller.refetch}>
              Retry
            </button>
            <button type="button" className="company-loop-btn" onClick={onBack}>
              Back to Practice
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!company || !playbook) {
    return (
      <div className="company-loop-shell">
        <div className="company-loop-status">
          <p className="text-sm font-semibold text-ink">Company loop playbook not found.</p>
          <button type="button" className="company-loop-btn mt-3" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to Practice
          </button>
        </div>
      </div>
    );
  }

  const busyTemplate = companyTemplate != null && creatingTemplate === companyTemplate.id;
  const prepPatterns = getCompanyPrepPatterns(companyId);

  return (
    <section
      className="company-loop-shell"
      aria-label={`${company.name} interview loop playbook`}
      style={{ '--company-practice-color': company.color } as CSSProperties}
    >
      <div className="company-loop-frame">
        <WorkspacePageHeader
          containerSize="large"
          onBack={onBack}
          backLabel="Practice Plans"
          icon={<CompanyAvatar company={company} size="lg" />}
          title={`${company.name} Hiring Playbook`}
          subtitle={playbook.headline}
          meta={playbook.typicalTimeline}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {companyTemplate ? (
                <button
                  type="button"
                  className="company-loop-primary-btn"
                  disabled={busyTemplate}
                  onClick={() => onUseTemplate(companyTemplate)}
                >
                  {busyTemplate ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden />
                  )}
                  Start {company.name} Coding Plan ({companyTemplate.problemCount})
                </button>
              ) : null}
              <button
                type="button"
                className="company-loop-btn"
                onClick={() => navigateTo(pagePath('interviews'))}
              >
                <Users className="h-3.5 w-3.5" aria-hidden />
                Open Mock Interview Board
              </button>
            </div>
          }
        />

        {controller.playbooks.length > 1 && onSelectCompany ? (
          <nav className="company-loop-switcher" aria-label="Switch company interview playbook">
            {controller.playbooks.map((pb) => {
              const meta = getInterviewCompany(pb.companyId);
              const active = pb.companyId === companyId;
              return (
                <button
                  key={pb.companyId}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  className={`company-loop-switcher__pill ${active ? 'is-active' : ''}`}
                  style={
                    meta?.color
                      ? ({ '--company-pill-color': meta.color } as CSSProperties)
                      : undefined
                  }
                  onClick={() => {
                    if (active) return;
                    setNotesDraft(null);
                    onSelectCompany(pb.companyId);
                  }}
                >
                  <span className="company-loop-switcher__dot" aria-hidden />
                  <span>{meta?.name ?? pb.companyId}</span>
                </button>
              );
            })}
          </nav>
        ) : null}

        <p className="company-loop-hero__summary">{playbook.processSummary}</p>

        {/* Level selector */}
        <div className="company-loop-levels" role="tablist" aria-label="Target engineering level">
          {LEVEL_TABS.map((tab) => {
            const active = initialLevel === tab.id;
            const proLevel = tab.id !== 'junior' && !controller.hasProLoops;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`company-loop-level-tab ${active ? 'is-active' : ''}`}
                onClick={() => handleLevelChange(tab.id)}
              >
                <span className="company-loop-level-tab__top">
                  <span>{tab.label}</span>
                  {proLevel ? <Lock className="h-3 w-3 text-ink3" aria-hidden /> : null}
                </span>
                <span className="company-loop-level-tab__sub">{tab.subtitle}</span>
              </button>
            );
          })}
        </div>

        {/* Readiness progress strip */}
        <div className="company-loop-readiness">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-ink">
              Loop readiness: {completedInLevel} / {levelRounds.length} rounds checked
            </span>
            <span className="font-mono text-ink3">
              ~{totalMinutes} min loop · {highCutCount} high-cut round
              {highCutCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="company-loop-progress-track" aria-hidden>
            <div
              className="company-loop-progress-fill"
              style={{
                width: `${
                  levelRounds.length > 0 ? (completedInLevel / levelRounds.length) * 100 : 0
                }%`,
              }}
            />
          </div>
        </div>

        {levelLocked ? (
          <PremiumFeatureUpsell
            feature={PREMIUM_CONTENT}
            title={`Unlock ${company.name} ${initialLevel === 'senior' ? 'Senior & Staff (L5+)' : 'Mid-Level (L4)'} Loop Playbooks`}
            lede="See exact evaluation rubrics, why candidates get down-leveled on high-cut rounds, curated candidate tips, Tech Encyclopedia bridges, and cloud-synced round tracking."
          />
        ) : null}

        {/* Round-by-round timeline */}
        <ol className="company-loop-rounds">
          {levelRounds.map((round, index) => (
            <RoundCard
              key={round.id}
              round={round}
              stepNumber={index + 1}
              completed={completedSet.has(round.id)}
              onNavigateUrl={navigateTo}
              onToggleComplete={() =>
                controller.toggleRoundCompleted(companyId, round.id, initialLevel)
              }
            />
          ))}
        </ol>

        {/* Personal loop notes */}
        <section className="company-loop-notes" aria-labelledby="company-loop-notes-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="company-loop-notes-heading" className="text-sm font-semibold text-ink">
              <MessageSquareText className="mr-1.5 inline h-4 w-4 text-accent" aria-hidden />
              Your {company.name} loop notes
            </h2>
            <span className="text-2xs text-ink3">
              {controller.canSyncCloud
                ? 'Synced to your Pro account'
                : 'Saved locally on this device'}
            </span>
          </div>
          <textarea
            className="company-loop-notes__input"
            rows={3}
            maxLength={4000}
            value={notesValue}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={() => {
              if (notesDraft !== null) {
                controller.saveNotes(companyId, notesDraft, initialLevel);
                setNotesDraft(null);
              }
            }}
            placeholder={`Track your recruiter dates, weak patterns, and STAR stories for ${company.name}…`}
          />
        </section>

        {prepPatterns ? (
          <section
            className="company-loop-notes"
            aria-label={`${company.name} DSA pattern order and memory rooms`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Topics to practice in order</h2>
              <span className="text-2xs text-ink3">{prepPatterns.tagline}</span>
            </div>
            <p className="text-xs leading-relaxed text-ink2">{prepPatterns.suggestedFocus}</p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {prepPatterns.patterns.map((pat) => (
                <li
                  key={pat.name}
                  className="rounded-lg border border-edge bg-studio p-3 text-xs text-ink2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{pat.name}</span>
                    <span className="font-mono text-[11px] text-ink3">{pat.note}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-ink3">
                    <strong className="text-ink2">
                      {pat.guide} · {pat.district}:
                    </strong>{' '}
                    {pat.cue}
                  </p>
                </li>
              ))}
            </ol>

            <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-ink3">
              Memory Rooms for {company.name}
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {prepPatterns.rooms.map((room) => {
                const freeRoomHref = freeRoomEntryHref({
                  company: company.id,
                  ref: 'company_portal',
                });
                return (
                  <div
                    key={room.title}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-edge bg-studio p-3"
                  >
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-ink3">
                        <Landmark className="h-3 w-3" aria-hidden />
                        Guide: {room.guide} · {room.district}
                      </span>
                      <h4 className="mt-1 text-xs font-semibold text-ink">{room.title}</h4>
                      <code className="mt-1.5 block text-[11px] leading-relaxed text-ink2">
                        {room.invariant}
                      </code>
                    </div>
                    <a
                      href={freeRoomHref}
                      className="text-xs font-semibold text-accent no-underline hover:underline"
                      onClick={(event) => {
                        const modified =
                          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
                        if (event.button !== 0 || modified) return;
                        event.preventDefault();
                        navigateTo(freeRoomHref);
                      }}
                    >
                      Try the free room: Two Sum →
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
}

function RoundCard({
  round,
  stepNumber,
  completed,
  onNavigateUrl,
  onToggleComplete,
}: {
  round: CompanyInterviewRound;
  stepNumber: number;
  completed: boolean;
  onNavigateUrl: (url: string) => void;
  onToggleComplete: () => void;
}) {
  return (
    <li
      className={`company-round-card ${completed ? 'is-completed' : ''} ${round.locked ? 'is-locked' : ''}`}
    >
      <div className="company-round-card__head">
        <div className="flex items-start gap-2.5">
          <span className="company-round-card__step" aria-hidden>
            {stepNumber}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="company-round-kind-pill">
                <RoundKindIcon kind={round.roundKind} />
                {ROUND_KIND_LABEL[round.roundKind]}
              </span>
              <span className="company-round-duration">
                <Clock className="h-3 w-3" aria-hidden />
                {round.durationMinutes} min
              </span>
              {round.highCut ? (
                <span className="company-round-cut-pill">
                  <AlertTriangle className="h-3 w-3" aria-hidden />
                  High-cut round
                </span>
              ) : null}
            </div>
            <h3 className="company-round-card__title">{round.title}</h3>
          </div>
        </div>

        {!round.locked ? (
          <button
            type="button"
            className={`company-round-check ${completed ? 'is-checked' : ''}`}
            aria-pressed={completed}
            onClick={onToggleComplete}
          >
            {completed ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden />
            ) : (
              <Circle className="h-4 w-4" aria-hidden />
            )}
            <span>{completed ? 'Prepared' : 'Mark prepared'}</span>
          </button>
        ) : (
          <span className="company-round-locked-pill">
            <Lock className="h-3 w-3" aria-hidden />
            Pro rubric
          </span>
        )}
      </div>

      <p className="company-round-card__summary">{round.summary}</p>

      {!round.locked ? (
        <>
          {round.highCut && round.highCutReason ? (
            <div className="company-round-warning">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
              <p>
                <strong>Why candidates miss here: </strong>
                {round.highCutReason}
              </p>
            </div>
          ) : null}

          {round.whatItTests.length > 0 ? (
            <div className="company-round-rubric">
              <p className="company-round-subhead">
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden />
                What this round evaluates
              </p>
              <ul>
                {round.whatItTests.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {round.candidateTips.length > 0 ? (
            <details className="company-round-tips">
              <summary>Tips from candidates ({round.candidateTips.length})</summary>
              <ul>
                {round.candidateTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </details>
          ) : null}

          {round.skillIds.length > 0 || round.courseSlugs.length > 0 ? (
            <div className="company-round-bridges">
              {round.courseSlugs.map((slug) => (
                <button
                  key={slug}
                  type="button"
                  className="company-round-bridge-chip company-round-bridge-chip--course"
                  onClick={() => onNavigateUrl(`/learn/map/${encodeURIComponent(slug)}`)}
                >
                  <Compass className="h-3 w-3" aria-hidden />
                  {COURSE_LABELS[slug] ?? slug}
                </button>
              ))}
              {round.skillIds.map((skillId) => (
                <button
                  key={skillId}
                  type="button"
                  className="company-round-bridge-chip"
                  onClick={() =>
                    onNavigateUrl(`${pagePath('tech')}/${encodeURIComponent(skillId)}`)
                  }
                >
                  <BookOpen className="h-3 w-3" aria-hidden />
                  Tech: {skillId}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-xs text-ink3">
          Upgrade to Pro to unlock this round&apos;s evaluation rubric, high-cut breakdown,
          candidate tips, and linked Tech Hub &amp; Course drills.
        </p>
      )}
    </li>
  );
}
