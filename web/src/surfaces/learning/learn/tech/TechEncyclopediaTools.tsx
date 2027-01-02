import { lazy, Suspense, useMemo, useState } from 'react';
import { CheckIcon, CopyIcon, GraduationCapIcon } from 'lucide-react';
import { TECH_COMPARISONS } from '@linearbits/encyclopedia/comparisons';
import { REFERENCE_STACKS } from '@linearbits/encyclopedia/stacks';
import { CAREER_ROADMAPS, type CareerRoadmap } from '@linearbits/encyclopedia/roadmaps';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getLiveCatalogSource, useLiveCatalog } from '@/content/catalogStore';
import type { lessonIdsForEntry } from '@/content/encyclopediaLessonLinks';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { Item } from '@/content/types';
import { buildAppUrl, pushAppUrl } from '@/lib/navigation/appRoute';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { prefetchCatalogProvider } from '@/shell/prefetchRoomChunks';
import { CapacityEstimatorPanel } from './CapacityEstimatorPanel';
import { SystemDesignBlueprintBuilder } from './SystemDesignBlueprintBuilder';
import { TechComparisonPanel } from './TechComparisonPanel';
import { TechStackPanel } from './TechStackPanel';
export {
  TechSkillCourseBridges,
  TechSkillIncidentsSection,
  TechSkillScaleStrip,
} from './TechSkillHeaderParts';

// The encyclopedia is not a catalog route, so a deep link has no live catalog;
// an entry with linked lessons brings the provider, like the Jobs prep panel.
// Headless: its layout wrapper and refresh banner have no place in an entry.
const LessonCatalogProvider = lazy(() =>
  prefetchCatalogProvider().then((m) => ({ default: m.CatalogProvider })),
);

/**
 * The lessons the encyclopedia links to an entry, titled as the live catalog has
 * them. The link table loads after the entry paints, like the lesson chips.
 */
const encyclopediaLessonLinksQuery = accountQuery<{
  readonly lessonIds: typeof lessonIdsForEntry;
} | null>(
  ['learning', 'encyclopedia-lesson-links'],
  () =>
    import('@/content/encyclopediaLessonLinks')
      .then(({ lessonIdsForEntry: lessonIds }) => ({ lessonIds }))
      .catch(() => null),
  { staleTime: Infinity },
);

export function TechSkillCourseLessons({
  skillId,
  onNavigate,
}: {
  skillId: string;
  onNavigate?: ((href: string) => void) | undefined;
}) {
  const runtime = useAppRuntime();
  const catalog = useLiveCatalog();
  const linksResult = useAccountQuery(encyclopediaLessonLinksQuery);
  const links = linksResult.data ?? null;

  const lessonIds = links?.lessonIds(skillId) ?? [];
  const loadCatalog = lessonIds.length > 0 && getLiveCatalogSource(runtime) !== 'api';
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
          <GraduationCapIcon className="h-4 w-4 text-accent" />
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

export function TechHubToolPanel({
  mode,
  skills,
  onSelectSkill,
  onCopyText,
  copied,
}: {
  mode: 'compare' | 'stacks' | 'roadmaps' | 'capacity' | 'blueprint' | 'adr';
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
    return (
      <TechComparisonPanel
        skills={skills}
        skillById={skillById}
        onSelectSkill={onSelectSkill}
        comparisonId={comparisonId}
        setComparisonId={setComparisonId}
        customLeft={customLeft}
        setCustomLeft={setCustomLeft}
        customRight={customRight}
        setCustomRight={setCustomRight}
        useCustomPair={useCustomPair}
        setUseCustomPair={setUseCustomPair}
        onCopyText={onCopyText}
        copied={copied}
      />
    );
  }
  if (mode === 'stacks') {
    return (
      <TechStackPanel
        skillById={skillById}
        onSelectSkill={onSelectSkill}
        stackId={stackId}
        setStackId={setStackId}
        checkedItems={checkedItems}
        setCheckedItems={setCheckedItems}
      />
    );
  }
  if (mode === 'capacity') {
    return <CapacityEstimatorPanel onCopyText={onCopyText} copied={copied} />;
  }
  if (mode === 'blueprint') {
    return <SystemDesignBlueprintBuilder onCopyText={onCopyText} copied={copied} />;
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
                      tabIndex={0}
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
        <button
          tabIndex={0}
          type="button"
          onClick={() => onCopyText(adrMarkdown)}
          className="tech-copy-code"
        >
          {copied ? <CheckIcon className="h-3 w-3" /> : <CopyIcon className="h-3 w-3" />}
          {copied ? 'Copied ADR' : 'Copy Markdown'}
        </button>
      </div>
      <pre className="tech-code max-h-72 overflow-auto">
        <code>{adrMarkdown}</code>
      </pre>
    </div>
  );
}
