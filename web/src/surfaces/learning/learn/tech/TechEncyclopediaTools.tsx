import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Compass,
  Copy,
  FileSpreadsheet,
  Flame,
  GitCompareArrows,
  GraduationCap,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { TECH_COMPARISONS, type TechComparison } from '@linearbits/encyclopedia/comparisons';
import { REFERENCE_STACKS, type ReferenceStack } from '@linearbits/encyclopedia/stacks';
import { CAREER_ROADMAPS, type CareerRoadmap } from '@linearbits/encyclopedia/roadmaps';
import { getLiveCatalogSource, useLiveCatalog } from '@/content/catalogStore';
import type { lessonIdsForEntry } from '@/content/encyclopediaLessonLinks';
import { enrichTechSkillWithAuthoredExtras } from '@/content/techSkillExtras';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { Item } from '@/content/types';
import { buildAppUrl, pushAppUrl } from '@/lib/navigation/appRoute';
import { prefetchCatalogProvider } from '@/shell/prefetchRoomChunks';
import { TechSkillIcon } from './TechSkillIcon';

export type EncyclopediaHubMode = 'browse' | 'compare' | 'stacks' | 'roadmaps' | 'adr';

// The encyclopedia is not a catalog route, so a deep link has no live catalog;
// an entry with linked lessons brings the provider, like the Jobs prep panel.
// Headless: its layout wrapper and refresh banner have no place in an entry.
const LessonCatalogProvider = lazy(() =>
  prefetchCatalogProvider().then((m) => ({ default: m.CatalogProvider })),
);

export function TechSkillScaleStrip({ skill }: { skill: TechSkillDef }) {
  const { scaleProfile: profile } = enrichTechSkillWithAuthoredExtras(skill);
  if (!profile) return null;

  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-1.5 text-2xs text-ink2"
      aria-label="Operational envelope"
    >
      {[
        ['Latency', profile.latencyTier],
        ['Ops', profile.opsComplexity],
        ['Curve', profile.learningCurve],
        ['Maturity', profile.maturity],
      ].map(([label, value]) => (
        <span
          key={label}
          className="rounded border border-border-default bg-surface-75 px-2 py-0.5 font-mono font-medium text-foreground-light"
        >
          {label}: {value}
        </span>
      ))}
      <span className="rounded border border-border-default bg-surface-100 px-2 py-0.5 text-foreground-lighter">
        Best for: {profile.bestForWorkload}
      </span>
    </div>
  );
}

export function TechSkillCourseBridges({
  skill,
  onNavigate,
}: {
  skill: TechSkillDef;
  onNavigate?: ((href: string) => void) | undefined;
}) {
  const links = enrichTechSkillWithAuthoredExtras(skill).courseLinks;
  if (!links?.length) return null;

  return (
    <section id="tech-courses" className="tech-skill-section">
      <div className="tech-skill-panel">
        <h3 className="tech-skill-section__title">
          <BookOpen className="h-4 w-4 text-accent" />
          Hands-on LinearBits courses
        </h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {links.map((bridge) => (
            <a
              key={`${bridge.courseSlug}:${bridge.path}`}
              href={bridge.path}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                if (onNavigate) onNavigate(bridge.path);
                else pushAppUrl(bridge.path);
              }}
              className="inline-flex flex-col rounded-[var(--radius)] border border-border-default bg-surface-75 px-3 py-2 text-left transition-colors hover:border-border-stronger hover:bg-surface-100"
            >
              <span className="text-xs font-semibold text-text">{bridge.title} →</span>
              <span className="text-2xs text-foreground-lighter">{bridge.focus}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * The lessons the encyclopedia links to an entry, titled as the live catalog has
 * them. The link table loads after the entry paints, like the lesson chips.
 */
export function TechSkillCourseLessons({
  skillId,
  onNavigate,
}: {
  skillId: string;
  onNavigate?: ((href: string) => void) | undefined;
}) {
  const catalog = useLiveCatalog();
  const [links, setLinks] = useState<{ readonly lessonIds: typeof lessonIdsForEntry } | null>(null);
  useEffect(() => {
    let live = true;
    import('@/content/encyclopediaLessonLinks').then(
      ({ lessonIdsForEntry: lessonIds }) => {
        if (live) setLinks({ lessonIds });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const lessonIds = links?.lessonIds(skillId) ?? [];
  const loadCatalog = lessonIds.length > 0 && getLiveCatalogSource() !== 'api';
  const lessons = new Map<string, Item>();
  for (const id of lessonIds) {
    const item = catalog.getItem(id);
    if (item?.kind === 'reading') lessons.set(item.id, item);
  }
  const catalogLoader = loadCatalog ? (
    <Suspense fallback={null}>
      <LessonCatalogProvider headless />
    </Suspense>
  ) : null;
  if (!lessons.size) return catalogLoader;

  return (
    <section id="tech-lessons" className="tech-skill-section">
      <div className="tech-skill-panel">
        <h3 className="tech-skill-section__title">
          <GraduationCap className="h-4 w-4 text-accent" />
          Learn it in a course
        </h3>
        <ul className="mt-2 grid gap-1.5">
          {[...lessons.values()].map((lesson) => {
            const href = buildAppUrl('workspace', '', `item=${encodeURIComponent(lesson.id)}`);
            return (
              <li key={lesson.id}>
                <a
                  href={href}
                  onClick={(event) => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
                      return;
                    }
                    event.preventDefault();
                    if (onNavigate) onNavigate(href);
                    else pushAppUrl(href);
                  }}
                  className="flex flex-col rounded-lg border border-line bg-panel2 px-3 py-2 text-left transition-colors hover:border-accent"
                >
                  <span className="text-xs font-semibold text-ink">{lesson.title} →</span>
                  <span className="text-2xs text-ink3">
                    {catalog.getCourse(lesson.courseId)?.title ?? ''}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
      {catalogLoader}
    </section>
  );
}

export function TechSkillIncidentsSection({ skill }: { skill: TechSkillDef }) {
  const enriched = enrichTechSkillWithAuthoredExtras(skill);
  const playbooks = enriched.incidentPlaybooks;
  if (!playbooks?.length) return null;

  return (
    <section id="tech-incidents" className="tech-skill-section">
      <div className="tech-skill-panel tech-skill-panel--warn">
        <h3 className="tech-skill-section__title">
          <ShieldAlert className="h-4 w-4 text-warn" />
          Production incident playbooks
        </h3>
        <div className="mt-2 space-y-2.5">
          {playbooks.map((pb) => (
            <div
              key={pb.symptom}
              className="rounded-[var(--radius)] border border-border-default bg-surface-75 p-2.5 text-xs"
            >
              <p className="font-semibold text-ink">
                <Flame className="mr-1 inline h-3.5 w-3.5 text-warn" />
                Symptom: {pb.symptom}
              </p>
              <p className="mt-1 text-ink2">
                <span className="font-medium text-ink">Root cause:</span> {pb.rootCause}
              </p>
              <p className="mt-1 text-ink2">
                <span className="font-medium text-accent">Immediate mitigation:</span>{' '}
                {pb.mitigation}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TechHubModeBar({
  mode,
  onModeChange,
}: {
  mode: EncyclopediaHubMode;
  onModeChange: (next: EncyclopediaHubMode) => void;
}) {
  const tabs: { id: EncyclopediaHubMode; label: string; icon: typeof Activity }[] = [
    { id: 'browse', label: 'Overview', icon: Activity },
    { id: 'compare', label: `Compare (${TECH_COMPARISONS.length})`, icon: GitCompareArrows },
    { id: 'stacks', label: `Reference Stacks (${REFERENCE_STACKS.length})`, icon: Layers },
    { id: 'roadmaps', label: `Roadmaps (${CAREER_ROADMAPS.length})`, icon: Compass },
    { id: 'adr', label: 'ADR Builder', icon: FileSpreadsheet },
  ];

  return (
    <div
      className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-border-default pb-3"
      role="tablist"
      aria-label="Encyclopedia tools"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onModeChange(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius)] border px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? 'border-border-brand bg-accentbg text-text'
                : 'border-border-default bg-surface-100 text-foreground-light hover:border-border-stronger hover:text-text'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function TechHubToolPanel({
  mode,
  skills,
  onSelectSkill,
  onCopyText,
  copied,
}: {
  mode: Exclude<EncyclopediaHubMode, 'browse'>;
  skills: readonly TechSkillDef[];
  onSelectSkill: (id: string) => void;
  onCopyText: (text: string) => void;
  copied: boolean;
}) {
  const skillById = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const [comparisonId, setComparisonId] = useState(TECH_COMPARISONS[0]?.id ?? '');
  const [customLeft, setCustomLeft] = useState(skills[0]?.id ?? 'postgresql');
  const [customRight, setCustomRight] = useState(skills[1]?.id ?? 'redis');
  const [useCustomPair, setUseCustomPair] = useState(false);

  const [stackId, setStackId] = useState(REFERENCE_STACKS[0]?.id ?? '');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [roadmapId, setRoadmapId] = useState(CAREER_ROADMAPS[0]?.id ?? '');

  const [adrContext, setAdrContext] = useState(
    'Selecting our primary service technology under strict p99 latency and operational simplicity bounds.',
  );
  const [adrChosenId, setAdrChosenId] = useState(skills[0]?.id ?? 'postgresql');
  const [adrRejectedId, setAdrRejectedId] = useState(skills[1]?.id ?? 'mongodb');

  if (mode === 'compare') {
    const activeMatchup: TechComparison | undefined =
      TECH_COMPARISONS.find((c) => c.id === comparisonId) ?? TECH_COMPARISONS[0];
    const leftSkill = skillById.get(customLeft);
    const rightSkill = skillById.get(customRight);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Head-to-Head Architecture Comparator
            </h2>
            <p className="text-xs text-ink3">
              Inspect curated production matchups or compare any two encyclopedia skills side by
              side.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUseCustomPair((v) => !v)}
            className="rounded border border-line bg-panel2 px-2.5 py-1 text-xs font-medium text-ink2 hover:text-ink"
          >
            {useCustomPair ? 'View curated matchups' : 'Compare custom pair'}
          </button>
        </div>

        {!useCustomPair && activeMatchup ? (
          <div className="space-y-3">
            <label className="block text-xs font-medium text-ink2">
              Matchup
              <select
                value={activeMatchup.id}
                onChange={(e) => setComparisonId(e.target.value)}
                className="mt-1 block w-full max-w-md rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
              >
                {TECH_COMPARISONS.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.title} ({comp.domain})
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-ink2">{activeMatchup.summary}</p>
            <div className="flex flex-wrap gap-1.5">
              {activeMatchup.skillIds.map((id) => {
                const target = skillById.get(id);
                if (!target) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectSkill(id)}
                    className="tech-related-chip"
                  >
                    <TechSkillIcon skillId={id} lucideName={target.icon} size="xs" />
                    {target.name}
                  </button>
                );
              })}
            </div>
            <div className="overflow-x-auto rounded-lg border border-line bg-panel">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-panel2">
                    <th className="p-2.5 font-semibold text-ink">Dimension</th>
                    {activeMatchup.skillIds.map((id) => (
                      <th key={id} className="p-2.5 font-semibold text-ink">
                        {skillById.get(id)?.name ?? id}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeMatchup.dimensions.map((dim) => (
                    <tr key={dim.dimension} className="border-b border-line/60">
                      <td className="p-2.5 font-medium text-ink">{dim.dimension}</td>
                      {activeMatchup.skillIds.map((id) => (
                        <td key={id} className="p-2.5 text-ink2">
                          {dim.breakdown[id] ?? '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              {activeMatchup.winnersByConstraint.map((w) => (
                <div
                  key={w.constraint}
                  className="rounded-lg border border-line bg-panel p-3 text-xs"
                >
                  <p className="font-semibold text-ink">When {w.constraint}:</p>
                  <p className="mt-1 text-accent">
                    Choose {skillById.get(w.winnerId)?.name ?? w.winnerId}
                  </p>
                  <p className="mt-0.5 text-ink3">{w.rationale}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-ink2">
                First technology
                <select
                  value={customLeft}
                  onChange={(e) => setCustomLeft(e.target.value)}
                  className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
                >
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-ink2">
                Second technology
                <select
                  value={customRight}
                  onChange={(e) => setCustomRight(e.target.value)}
                  className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
                >
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {[leftSkill, rightSkill].map((item, idx) =>
                item ? (
                  <div
                    key={`${item.id}-${idx}`}
                    className="rounded-lg border border-line bg-panel p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSkill(item.id)}
                        className="font-semibold text-ink hover:text-accent"
                      >
                        {item.name} →
                      </button>
                      <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs text-ink3">
                        {item.kind}
                      </span>
                    </div>
                    <p className="mt-1 text-ink3">{item.summary}</p>
                    <p className="mt-2 font-semibold text-ink">When to use</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-ink2">
                      {(item.whenToUse ?? []).slice(0, 3).map((u) => (
                        <li key={u}>{u}</li>
                      ))}
                    </ul>
                    <p className="mt-2 font-semibold text-ink">When to avoid</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-ink3">
                      {(item.whenNot ?? []).slice(0, 3).map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'stacks') {
    const stack: ReferenceStack | undefined =
      REFERENCE_STACKS.find((s) => s.id === stackId) ?? REFERENCE_STACKS[0];
    if (!stack) return null;
    const mergedChecks = stack.skillIds.flatMap((id) => {
      const sk = skillById.get(id);
      return (sk?.productionChecklist ?? []).slice(0, 2).map((item) => ({
        key: `${id}:${item}`,
        skillName: sk?.name ?? id,
        item,
      }));
    });
    const completedCount = mergedChecks.filter((c) => checkedItems[c.key]).length;

    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Reference Production Architecture Stacks
          </h2>
          <p className="text-xs text-ink3">
            Battle-tested multi-layer stacks with target SLOs, failure drills, and unified launch
            checklists.
          </p>
        </div>
        <label className="block text-xs font-medium text-ink2">
          Architecture blueprint
          <select
            value={stack.id}
            onChange={(e) => setStackId(e.target.value)}
            className="mt-1 block w-full max-w-md rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
          >
            {REFERENCE_STACKS.map((st) => (
              <option key={st.id} value={st.id}>
                {st.title} — {st.targetSlo}
              </option>
            ))}
          </select>
        </label>
        <div className="rounded-lg border border-line bg-panel p-3.5 text-xs">
          <p className="font-semibold text-ink">{stack.tagline}</p>
          <p className="mt-1 text-ink3">
            Target SLO: <span className="text-ink2">{stack.targetSlo}</span> · Workload:{' '}
            <span className="text-ink2">{stack.workloadProfile}</span>
          </p>
          <div className="mt-3 space-y-2">
            {stack.layers.map((layer) => (
              <div key={layer.layer} className="rounded border border-line/70 bg-panel2 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{layer.layer}</span>
                  <div className="flex flex-wrap gap-1">
                    {layer.skillIds.map((id) => {
                      const sk = skillById.get(id);
                      return sk ? (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectSkill(id)}
                          className="tech-related-chip"
                        >
                          {sk.name}
                        </button>
                      ) : null;
                    })}
                  </div>
                </div>
                <p className="mt-1 text-ink2">{layer.responsibility}</p>
                <p className="mt-0.5 text-ink3">{layer.notes}</p>
              </div>
            ))}
          </div>
        </div>
        {mergedChecks.length > 0 ? (
          <div className="rounded-lg border border-line bg-panel p-3.5 text-xs">
            <p className="font-semibold text-ink">
              Pre-Launch Stack Readiness Audit ({completedCount}/{mergedChecks.length} verified)
            </p>
            <div className="mt-2 space-y-1.5">
              {mergedChecks.map((check) => (
                <label key={check.key} className="flex items-start gap-2 text-ink2">
                  <input
                    type="checkbox"
                    checked={Boolean(checkedItems[check.key])}
                    onChange={() =>
                      setCheckedItems((prev) => ({ ...prev, [check.key]: !prev[check.key] }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="text-ink">[{check.skillName}]</strong> {check.item}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (mode === 'roadmaps') {
    const roadmap: CareerRoadmap | undefined =
      CAREER_ROADMAPS.find((r) => r.id === roadmapId) ?? CAREER_ROADMAPS[0];
    if (!roadmap) return null;

    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Role-Based Engineering Roadmaps</h2>
          <p className="text-xs text-ink3">
            Ordered 4-stage mastery sequences from core foundations to Staff-level architecture
            capstones.
          </p>
        </div>
        <label className="block text-xs font-medium text-ink2">
          Engineering track
          <select
            value={roadmap.id}
            onChange={(e) => setRoadmapId(e.target.value)}
            className="mt-1 block w-full max-w-md rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
          >
            {CAREER_ROADMAPS.map((rm) => (
              <option key={rm.id} value={rm.id}>
                {rm.title} ({rm.estimatedMonths})
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-ink2">{roadmap.roleSummary}</p>
        <div className="space-y-2.5">
          {roadmap.stages.map((stage, idx) => (
            <div key={stage.id} className="rounded-lg border border-line bg-panel p-3 text-xs">
              <p className="font-semibold text-ink">
                Stage {idx + 1}: {stage.title}
              </p>
              <p className="mt-1 text-ink2">{stage.outcome}</p>
              <p className="mt-1 text-ink3">Milestone check: {stage.milestoneCheck}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {stage.skillIds.map((id) => {
                  const sk = skillById.get(id);
                  return sk ? (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectSkill(id)}
                      className="tech-related-chip"
                    >
                      {sk.name}
                    </button>
                  ) : null;
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-accent/40 bg-panel2 p-3 text-xs">
          <p className="font-semibold text-ink">Staff Capstone Scenario</p>
          <p className="mt-1 text-ink2">{roadmap.capstoneScenario}</p>
        </div>
      </div>
    );
  }

  // ADR Builder
  const chosen = skillById.get(adrChosenId) ?? skills[0];
  const rejected = skillById.get(adrRejectedId) ?? skills[1];
  const adrMarkdown = chosen
    ? [
        `# ADR: Adopt ${chosen.name}${rejected && rejected.id !== chosen.id ? ` over ${rejected.name}` : ''}`,
        '',
        '## Status',
        'Proposed',
        '',
        '## Context',
        adrContext,
        '',
        '## Decision',
        `Adopt **${chosen.name}** (${chosen.summary})`,
        '',
        '### Why this fits our constraints',
        ...(chosen.whenToUse ?? []).map((u) => `- ${u}`),
        '',
        ...(rejected && rejected.id !== chosen.id
          ? [
              `## Rejected Alternative: ${rejected.name}`,
              ...(rejected.whenNot ?? []).map((n) => `- ${n}`),
              '',
            ]
          : []),
        '## Risks & Pitfalls to Mitigate',
        ...(chosen.pitfalls ?? []).map((p) => `- **${p.title}**: ${p.detail ?? ''}`),
        '',
        '## Production Launch Readiness Checklist',
        ...(chosen.productionChecklist ?? []).map((c) => `- [ ] ${c}`),
      ].join('\n')
    : '';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink">
          Architecture Decision Record (ADR) Builder
        </h2>
        <p className="text-xs text-ink3">
          Draft a grounded Markdown ADR from authored decision boundaries, pitfalls, and launch
          checklists.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-ink2">
          Chosen technology
          <select
            value={adrChosenId}
            onChange={(e) => setAdrChosenId(e.target.value)}
            className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
          >
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-ink2">
          Primary rejected alternative
          <select
            value={adrRejectedId}
            onChange={(e) => setAdrRejectedId(e.target.value)}
            className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
          >
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs font-medium text-ink2">
        Architectural context & constraints
        <textarea
          rows={2}
          value={adrContext}
          onChange={(e) => setAdrContext(e.target.value)}
          className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
        />
      </label>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-ink">Generated ADR Markdown</span>
        <button type="button" onClick={() => onCopyText(adrMarkdown)} className="tech-copy-code">
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied ADR' : 'Copy Markdown'}
        </button>
      </div>
      <pre className="tech-code max-h-72 overflow-auto">
        <code>{adrMarkdown}</code>
      </pre>
    </div>
  );
}
