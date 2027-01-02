import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  ArrowLeftIcon,
  LandmarkIcon,
  Loader2Icon,
  LockIcon,
  MessageSquareTextIcon,
  PlayIcon,
  UsersIcon,
} from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { freeRoomEntryHref } from '@/lib/navigation/walkRoomHref';
import { pagePath } from '@/lib/navigation/appRoute';
import { useCollabBridgeStore } from '@/store/collab';
import type { CompanyInterviewPlaybook, CompanyLoopLevel } from '@/platform/api/companyLoopsApi';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import { COMPANY_LOOPS } from '@/surfaces/learning/learn/premium/premiumFeatures';
import type { PlanTemplateView } from '../data/planTemplatesApi';
import { AccountSaveNotice } from '../../tech/AccountSaveNotice';
import type { AccountSaveStatus } from '../../tech/accountSaveMode';
import { CompanyLoopBriefToolbar } from './CompanyLoopBriefToolbar';
import { CompanyLoopRoundCard } from './CompanyLoopRoundCard';
import { getCompanyPrepPatterns } from './companyPrepPatterns';
import type { CompanyLoopsController } from './useCompanyLoopsController';
import './company-loops.css';

const LEVEL_TABS: readonly { id: CompanyLoopLevel; label: string; subtitle: string }[] = [
  { id: 'junior', label: 'Intern / New Grad', subtitle: 'L3 · Foundations' },
  { id: 'mid', label: 'Mid-Level SWE', subtitle: 'L4 · Ownership & Scale' },
  { id: 'senior', label: 'Senior & Staff', subtitle: 'L5+ · Architecture & Scope' },
];

const SAVE_LINES: Record<AccountSaveStatus, string> = {
  saved: 'Synced to your Pro account',
  device: 'Saved locally on this device',
  loading: 'Loading your saved notes…',
  error: 'Kept on this device for now',
  unconfirmed: 'Kept on this device for now',
  unsent: 'Kept on this device for now',
  overflow: 'Some notes are only on this device',
};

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
  const [notesDraft, setNotesDraft] = useState<{ text: string; base: string } | null>(null);
  const [roundFilter, setRoundFilter] = useState<'all' | 'remaining' | 'high-cut'>('all');
  const scope = `${controller.viewerScope}:${companyId}`;
  const [previousScope, setPreviousScope] = useState(scope);
  if (previousScope !== scope) {
    setPreviousScope(scope);
    setRoundFilter('all');
    setNotesDraft(null);
  }
  const savedNotes = savedProgress?.notes ?? '';
  const notesValue = notesDraft?.text ?? savedNotes;
  const saveNotes = () => {
    if (!notesDraft) return;
    controller.saveNotes(companyId, notesDraft.text, initialLevel, notesDraft.base);
    setNotesDraft(null);
  };
  const levelTabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleLevelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = LEVEL_TABS.findIndex((t) => t.id === initialLevel);
    if (currentIdx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (currentIdx + 1) % LEVEL_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + LEVEL_TABS.length) % LEVEL_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = LEVEL_TABS.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const next = LEVEL_TABS[nextIdx];
    if (!next) return;
    handleLevelChange(next.id);
    levelTabRefs.current[nextIdx]?.focus();
  };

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
  const remainingRounds = levelRounds.filter((r) => !completedSet.has(r.id));
  const remainingMinutes = remainingRounds.reduce((acc, r) => acc + r.durationMinutes, 0);
  const highCutCount = levelRounds.filter((r) => r.highCut).length;
  const levelLocked = levelRounds.length > 0 && levelRounds.every((r) => r.locked);
  const visibleRounds = levelRounds.filter((round) => {
    if (roundFilter === 'remaining') return !completedSet.has(round.id);
    if (roundFilter === 'high-cut') return round.highCut;
    return true;
  });
  const levelSkillIds = useMemo(
    () => [...new Set(levelRounds.filter((r) => !r.locked).flatMap((r) => r.skillIds))],
    [levelRounds],
  );

  const handleLevelChange = (level: CompanyLoopLevel) => {
    if (level !== initialLevel) setRoundFilter('all');
    onSelectLevel(level);
    if (level === 'junior' || controller.hasProLoops) {
      controller.setTargetLevel(companyId, level);
    }
  };

  if (controller.loading && !playbook) {
    return (
      <div className="company-loop-shell">
        <div className="company-loop-status" role="status">
          <Loader2Icon className="h-4 w-4 animate-spin text-accent" aria-hidden />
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
            <button
              tabIndex={0}
              type="button"
              className="company-loop-btn"
              onClick={controller.refetch}
            >
              Retry
            </button>
            <button tabIndex={0} type="button" className="company-loop-btn" onClick={onBack}>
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
          <button tabIndex={0} type="button" className="company-loop-btn mt-3" onClick={onBack}>
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden />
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
          icon={
            <CompanyAvatar company={company} size="sm" className="border-0 bg-transparent p-0.5" />
          }
          title={`${company.name} Hiring Playbook`}
          subtitle={playbook.headline}
          meta={playbook.typicalTimeline}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {companyTemplate ? (
                <button
                  tabIndex={busyTemplate ? -1 : 0}
                  type="button"
                  className="company-loop-primary-btn"
                  disabled={busyTemplate}
                  onClick={() => onUseTemplate(companyTemplate)}
                >
                  {busyTemplate ? (
                    <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <PlayIcon className="h-4 w-4" aria-hidden />
                  )}
                  Start {company.name} Coding Plan ({companyTemplate.problemCount})
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                className="company-loop-btn"
                onClick={() => useCollabBridgeStore.getState().openHub('overview')}
              >
                <UsersIcon className="h-3.5 w-3.5" aria-hidden />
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
                  tabIndex={0}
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
        <div
          className="company-loop-levels"
          role="tablist"
          aria-label="Target engineering level"
          onKeyDown={handleLevelKeyDown}
        >
          {LEVEL_TABS.map((tab, idx) => {
            const active = initialLevel === tab.id;
            const proLevel = tab.id !== 'junior' && !controller.hasProLoops;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  levelTabRefs.current[idx] = node;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className={`company-loop-level-tab ${active ? 'is-active' : ''}`}
                onClick={() => handleLevelChange(tab.id)}
              >
                <span className="company-loop-level-tab__top">
                  <span>{tab.label}</span>
                  {proLevel ? <LockIcon className="h-3 w-3 text-ink3" aria-hidden /> : null}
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
            <div className="flex flex-wrap items-center gap-3">
              {levelSkillIds.length > 0 ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="font-medium text-accent hover:underline"
                  onClick={() =>
                    navigateTo(
                      `${pagePath('tech')}?mode=questions&skills=${encodeURIComponent(levelSkillIds.join(','))}`,
                    )
                  }
                >
                  Drill {levelSkillIds.length} level skills in Interview Bank →
                </button>
              ) : null}
              <span className="font-mono text-ink3">
                ~{totalMinutes} min loop · {remainingMinutes} min left · {highCutCount} high-cut
                round
                {highCutCount === 1 ? '' : 's'}
              </span>
            </div>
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

        <CompanyLoopBriefToolbar
          companyName={company.name}
          level={initialLevel}
          rounds={levelRounds}
          completedSet={completedSet}
          notes={notesValue}
          locked={levelLocked}
        />

        {levelLocked ? (
          <PremiumFeatureUpsell
            feature={COMPANY_LOOPS}
            title={`Unlock ${company.name} ${initialLevel === 'senior' ? 'Senior & Staff (L5+)' : 'Mid-Level (L4)'} Loop Playbooks`}
            lede="See exact evaluation rubrics, why candidates get down-leveled on high-cut rounds, curated candidate tips, Tech Encyclopedia bridges, and cloud-synced round tracking."
          />
        ) : null}

        {levelRounds.length > 0 && !levelLocked ? (
          <div role="group" aria-label="Filter rounds" className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'All rounds', levelRounds.length],
                ['remaining', 'To prepare', remainingRounds.length],
                ['high-cut', 'High-cut', highCutCount],
              ] as const
            ).map(([value, label, count]) => (
              <button
                tabIndex={0}
                type="button"
                key={value}
                aria-pressed={roundFilter === value}
                onClick={() => setRoundFilter(value)}
                className="company-loop-btn aria-pressed:border-accent aria-pressed:bg-accent/10"
              >
                {label} ({count})
              </button>
            ))}
          </div>
        ) : null}
        {visibleRounds.length === 0 ? (
          <p role="status" className="py-3 text-sm text-ink2">
            {roundFilter === 'remaining'
              ? 'All rounds prepared.'
              : 'No rounds match this selection.'}
          </p>
        ) : null}
        <ol className="company-loop-rounds">
          {visibleRounds.map((round) => (
            <CompanyLoopRoundCard
              key={round.id}
              round={round}
              stepNumber={levelRounds.indexOf(round) + 1}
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
              <MessageSquareTextIcon className="mr-1.5 inline h-4 w-4 text-accent" aria-hidden />
              Your {company.name} loop notes
            </h2>
            <span className="text-xs text-ink3">{SAVE_LINES[controller.saveStatus]}</span>
          </div>
          <AccountSaveNotice status={controller.saveStatus} onRetry={controller.retrySave} />
          <textarea
            className="company-loop-notes__input"
            aria-labelledby="company-loop-notes-heading"
            rows={3}
            maxLength={4000}
            value={notesValue}
            onChange={(e) => {
              const text = e.target.value;
              setNotesDraft((draft) => ({ text, base: draft?.base ?? savedNotes }));
            }}
            onBlur={saveNotes}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return;
              event.preventDefault();
              saveNotes();
            }}
            placeholder={`Track your recruiter dates, weak patterns, and STAR stories for ${company.name}…`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink2">
            <span className="tabular-nums">{notesValue.length} / 4000</span>
            {notesDraft ? <span>Save with Ctrl or ⌘ + Enter</span> : null}
          </div>
        </section>

        {prepPatterns ? (
          <section
            className="company-loop-notes"
            aria-label={`${company.name} DSA pattern order and memory rooms`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Topics to practice in order</h2>
              <span className="text-xs text-ink3">{prepPatterns.tagline}</span>
            </div>
            <p className="text-xs leading-relaxed text-ink2">{prepPatterns.suggestedFocus}</p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {prepPatterns.patterns.map((pat) => (
                <li
                  key={pat.name}
                  className="rounded-md border border-edge bg-studio p-3 text-xs text-ink2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{pat.name}</span>
                    <span className="font-mono text-xs text-ink3">{pat.note}</span>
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
                const roomHref =
                  room.slug === 'two-pointers'
                    ? freeRoomEntryHref({
                        company: company.id,
                        ref: 'company_portal',
                      })
                    : '/learn/memory/rooms';
                return (
                  <div
                    key={room.title}
                    className="flex flex-col justify-between gap-2 rounded-md border border-edge bg-studio p-3"
                  >
                    <div>
                      <span className="inline-flex items-center gap-1 text-xs text-ink3">
                        <LandmarkIcon className="h-3 w-3" aria-hidden />
                        Guide: {room.guide} · {room.district}
                      </span>
                      <h4 className="mt-1 text-xs font-semibold text-ink">{room.title}</h4>
                      <code className="mt-1.5 block text-xs leading-relaxed text-ink2">
                        {room.invariant}
                      </code>
                    </div>
                    <a
                      href={roomHref}
                      className="text-xs font-semibold text-accent no-underline hover:underline"
                      onClick={(event) => {
                        const modified =
                          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
                        if (event.button !== 0 || modified) return;
                        event.preventDefault();
                        navigateTo(roomHref);
                      }}
                    >
                      Walk {room.title} →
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
