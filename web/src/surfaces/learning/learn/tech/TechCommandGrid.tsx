import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronRight,
  FileText,
  GripVertical,
  LayoutGrid,
  List,
  Printer,
  Search,
  Star,
  Table2,
  X,
} from 'lucide-react';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import type { TechPrepController } from './useTechPrepController';
import {
  applyCategoryOrder,
  filterSkillsByDomain,
  masteryPercent,
  reorderCategoryIds,
  TECH_DOMAIN_PRESETS,
  type TechDomainPresetId,
} from './techPrepModel';
import { TechCategoryIcon, TechSkillIcon, techSkillBrandColor } from './TechSkillIcon';
import { searchSkills } from './techSearch';
import { countLabel } from '@/lib/utils/plural';

import {
  MasteryRing,
  TechCommandTable,
  type FlatSortMode,
  type GridViewMode,
} from './TechCommandParts';

export function TechCommandGrid({
  skills,
  categories,
  controller,
  resumeSkillIds,
  onSelectSkill,
  onOpenStudyPack,
  onOpenInterviewBank,
}: {
  skills: readonly TechSkillDef[];
  categories: readonly TechSkillCategoryDef[];
  controller: TechPrepController;
  resumeSkillIds?: ReadonlySet<string> | undefined;
  onSelectSkill: (skillId: string) => void;
  onOpenStudyPack: () => void;
  onOpenInterviewBank?: ((skillIds?: string[]) => void) | undefined;
}) {
  const [domain, setDomain] = useState<TechDomainPresetId>('full-stack');
  const [viewMode, setViewMode] = useState<GridViewMode>('grouped');
  const [flatSort, setFlatSort] = useState<FlatSortMode>('az');
  const [inlineQuery, setInlineQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [dragCategoryId, setDragCategoryId] = useState<string | null>(null);

  const studyPackSkillIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of controller.studyPackItems) {
      if (item.kind === 'skill') set.add(item.skillId);
    }
    return set;
  }, [controller.studyPackItems]);

  const domainSkills = useMemo(() => filterSkillsByDomain(skills, domain), [skills, domain]);

  const matches = useMemo(() => {
    const all = inlineQuery.trim() ? searchSkills(domainSkills, inlineQuery, 'all') : domainSkills;
    const resume = all.filter((skill) => resumeSkillIds?.has(skill.id));
    const starred = all.filter((skill) => controller.skillStateById.get(skill.id)?.starred);
    const progress = all.filter((skill) => {
      const state = controller.skillStateById.get(skill.id);
      return state?.mastery === 'studying' || state?.mastery === 'mastered';
    });
    return { all, resume, starred, progress };
  }, [domainSkills, inlineQuery, controller.skillStateById, resumeSkillIds]);
  const filteredSkills =
    viewMode === 'starred' || viewMode === 'progress' || viewMode === 'resume'
      ? matches[viewMode]
      : matches.all;

  const orderedGroups = useMemo(() => {
    const allowedCatIds = TECH_DOMAIN_PRESETS.find((p) => p.id === domain)?.categoryIds;
    const allowedSet = allowedCatIds ? new Set(allowedCatIds) : null;
    const byCat = new Map<string, TechSkillDef[]>();
    const seen = new Map<string, Set<string>>();
    for (const skill of filteredSkills) {
      for (const cid of skill.categoryIds) {
        if (allowedSet && !allowedSet.has(cid)) continue;
        const catSeen = seen.get(cid) ?? new Set<string>();
        if (catSeen.has(skill.id)) continue;
        catSeen.add(skill.id);
        seen.set(cid, catSeen);
        const bucket = byCat.get(cid) ?? [];
        bucket.push(skill);
        byCat.set(cid, bucket);
      }
    }
    const groups: { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] }[] = [];
    for (const cat of categories) {
      const items = byCat.get(cat.id);
      if (items?.length) groups.push({ category: cat, items });
    }
    return applyCategoryOrder(groups, controller.categoryOrder);
  }, [filteredSkills, categories, domain, controller.categoryOrder]);

  const flatSkills = useMemo(() => {
    const list = [...filteredSkills];
    if (flatSort === 'za') {
      list.sort((a, b) => b.name.localeCompare(a.name));
    } else if (flatSort === 'practiced') {
      list.sort((a, b) => {
        const aAttempts = controller.statsBySkill[a.id]?.attemptCount ?? 0;
        const bAttempts = controller.statsBySkill[b.id]?.attemptCount ?? 0;
        if (bAttempts !== aAttempts) return bAttempts - aAttempts;
        return a.name.localeCompare(b.name);
      });
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [filteredSkills, flatSort, controller.statsBySkill]);

  const totals = useMemo(() => {
    let mastered = 0;
    let studying = 0;
    let totalQuestions = 0;
    let curatedQuestions = 0;
    let resumeMatched = 0;
    for (const skill of skills) {
      if (skill.interviewQuestions?.length) {
        totalQuestions += skill.interviewQuestions.length;
        curatedQuestions += skill.interviewQuestions.filter((q) => q.source === 'curated').length;
      } else {
        totalQuestions += skill.interviewAngles?.length ?? 0;
      }
      if (resumeSkillIds?.has(skill.id)) resumeMatched += 1;
      const st = controller.skillStateById.get(skill.id);
      if (st?.mastery === 'mastered') mastered += 1;
      else if (st?.mastery === 'studying') studying += 1;
    }
    return { mastered, studying, totalQuestions, curatedQuestions, resumeMatched };
  }, [skills, controller.skillStateById, resumeSkillIds]);

  const moveCategory = (catId: string, delta: -1 | 1) => {
    const currentIds = orderedGroups
      .map((g) => g.category?.id)
      .filter((id): id is string => Boolean(id));
    const idx = currentIds.indexOf(catId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= currentIds.length) return;
    controller.setCategoryOrder(reorderCategoryIds(currentIds, catId, currentIds[targetIdx]!));
  };

  const handleDropCategory = (targetCatId: string) => {
    if (!dragCategoryId || dragCategoryId === targetCatId) {
      setDragCategoryId(null);
      return;
    }
    const currentIds = orderedGroups
      .map((g) => g.category?.id)
      .filter((id): id is string => Boolean(id));
    controller.setCategoryOrder(reorderCategoryIds(currentIds, dragCategoryId, targetCatId));
    setDragCategoryId(null);
  };

  const activePreset =
    TECH_DOMAIN_PRESETS.find((preset) => preset.id === domain) ?? TECH_DOMAIN_PRESETS[0]!;

  const renderCard = (skill: TechSkillDef) => {
    const st = controller.skillStateById.get(skill.id);
    const stats = controller.statsBySkill[skill.id];
    const pct = masteryPercent(st, stats?.bestScorePct);
    const mastered = st?.mastery === 'mastered';
    const starred = st?.starred ?? false;
    const inPack = studyPackSkillIds.has(skill.id);
    const brand = techSkillBrandColor(skill.id);
    const qCount = skill.interviewQuestions?.length ?? skill.interviewAngles?.length ?? 0;
    const codeCount = skill.usageExamples?.length ?? 0;
    const onResume = Boolean(resumeSkillIds?.has(skill.id));

    return (
      <div
        key={skill.id}
        className={`tech-topic-card ${mastered ? 'is-mastered' : ''} ${onResume ? 'is-on-resume' : ''}`}
        style={{ '--tech-brand': brand ?? 'var(--accent)' } as CSSProperties}
      >
        <button
          type="button"
          className="tech-topic-card__main"
          onClick={() => onSelectSkill(skill.id)}
          aria-label={`Open ${skill.name}`}
        >
          <div className="tech-topic-card__top">
            <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="sm" />
            <span className="tech-topic-card__name">{skill.name}</span>
            {onResume ? <span className="tech-cmdk-badge is-accent shrink-0">CV</span> : null}
            <ChevronRight className="tech-topic-card__chevron h-3.5 w-3.5 text-ink3" aria-hidden />
          </div>
          <p className="tech-topic-card__summary">{skill.summary}</p>
          <div className="tech-topic-card__meta">
            <span>{qCount} Qs</span>
            {skill.scaleProfile ? <span>· {skill.scaleProfile.latencyTier}</span> : null}
            {codeCount > 0 ? <span>· {codeCount} Code</span> : null}
            {stats?.bestScorePct ? <span>· Best {stats.bestScorePct}%</span> : null}
          </div>
        </button>

        <div className="tech-topic-card__foot">
          <div
            className="tech-topic-card__progress"
            title={mastered ? 'Mastered (100%)' : `${pct}% readiness`}
          >
            <MasteryRing percent={pct} mastered={mastered} />
            <span className="text-2xs font-medium text-ink3">
              {mastered ? 'Mastered' : st?.mastery === 'studying' ? 'Studying' : `${pct}%`}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`tech-topic-card__icon-btn ${inPack ? 'is-active' : ''}`}
              aria-pressed={inPack}
              aria-label={
                inPack ? `Remove ${skill.name} from Study Pack` : `Add ${skill.name} to Study Pack`
              }
              title={inPack ? 'In Study Pack' : 'Add to Study Pack'}
              onClick={() =>
                controller.toggleStudyPackItem({
                  id: `skill:${skill.id}`,
                  skillId: skill.id,
                  kind: 'skill',
                  label: skill.name,
                })
              }
            >
              {inPack ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              className={`tech-topic-card__icon-btn ${starred ? 'is-starred' : ''}`}
              aria-pressed={starred}
              aria-label={starred ? `Unstar ${skill.name}` : `Star ${skill.name}`}
              title={starred ? 'Starred' : 'Bookmark topic'}
              onClick={() => controller.toggleSkillStar(skill.id)}
            >
              <Star className={`h-3.5 w-3.5 ${starred ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="tech-command-grid">
      <header className="tech-wb-header">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-base font-semibold tracking-tight text-ink">
              Engineering Encyclopedia
            </h2>
            <span className="tech-facet tech-facet--compact">{activePreset.label}</span>
          </div>
          <p className="mt-0.5 text-xs text-ink3">
            Resume-hover expertise profiles, structured interview rubrics, production runbooks &amp;
            decision guides.
          </p>
        </div>
        <div className="tech-telemetry-strip" role="group" aria-label="Your Tech Hub progress">
          <div className="tech-telemetry-item">
            <span className="tech-telemetry-item__label">Topics</span>
            <span className="tech-telemetry-item__val">{skills.length}</span>
          </div>
          <div className="tech-telemetry-item">
            <span className="tech-telemetry-item__label">Interview Qs</span>
            <span className="tech-telemetry-item__val">
              {totals.totalQuestions}
              {totals.curatedQuestions > 0 ? (
                <span className="ml-1 font-normal text-accent">({totals.curatedQuestions}★)</span>
              ) : null}
            </span>
          </div>
          {totals.resumeMatched > 0 ? (
            <div className="tech-telemetry-item">
              <span className="tech-telemetry-item__label">On Resume</span>
              <span className="tech-telemetry-item__val text-accent">{totals.resumeMatched}</span>
            </div>
          ) : null}
          <div className="tech-telemetry-item">
            <span className="tech-telemetry-item__label">Mastered</span>
            <span className="tech-telemetry-item__val">{totals.mastered}</span>
          </div>
          <div className="tech-telemetry-item">
            <span className="tech-telemetry-item__label">Practiced Qs</span>
            <span className="tech-telemetry-item__val">{controller.practicedQuestionIds.size}</span>
          </div>
        </div>
      </header>

      <div className="tech-domain-pills" role="group" aria-label="Engineering domains">
        {TECH_DOMAIN_PRESETS.map((preset) => {
          const active = domain === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              className={`tech-domain-pill ${active ? 'is-active' : ''}`}
              onClick={() => setDomain(preset.id)}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="tech-command-toolbar">
        <div className="tech-command-search">
          <Search className="tech-command-search__icon h-3.5 w-3.5" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={inlineQuery}
            onChange={(e) => setInlineQuery(e.target.value)}
            placeholder={`Filter ${countLabel(domainSkills.length, 'topic')}…`}
            aria-label="Filter topics in command grid"
          />
          {inlineQuery ? (
            <button
              type="button"
              className="tech-command-search__clear"
              aria-label="Clear topic filter"
              onClick={() => {
                setInlineQuery('');
                searchRef.current?.focus();
              }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="tech-command-controls">
          <div className="tech-view-switch" role="group" aria-label="Topic layout">
            <button
              type="button"
              className={viewMode === 'grouped' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'grouped'}
              onClick={() => setViewMode('grouped')}
              title="Group by category"
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
              Grouped
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              title="High-density telemetry table"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden />
              Table
            </button>
            <button
              type="button"
              className={viewMode === 'flat' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'flat'}
              onClick={() => setViewMode('flat')}
              title="Flat sortable grid"
            >
              <List className="h-3.5 w-3.5" aria-hidden />
              A–Z
            </button>
            {(resumeSkillIds?.size ?? 0) > 0 ? (
              <button
                type="button"
                className={viewMode === 'resume' ? 'is-active' : undefined}
                aria-pressed={viewMode === 'resume'}
                onClick={() => setViewMode('resume')}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden />
                On Resume ({matches.resume.length})
              </button>
            ) : null}
            <button
              type="button"
              className={viewMode === 'starred' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'starred'}
              onClick={() => setViewMode('starred')}
            >
              <Star className="h-3.5 w-3.5" aria-hidden />
              Starred ({matches.starred.length})
            </button>
            <button
              type="button"
              className={viewMode === 'progress' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'progress'}
              onClick={() => setViewMode('progress')}
            >
              Active ({matches.progress.length})
            </button>
          </div>

          {viewMode === 'flat' || viewMode === 'table' ? (
            <select
              aria-label="Sort flat topics"
              value={flatSort}
              onChange={(e) => setFlatSort(e.target.value as FlatSortMode)}
              className="tech-command-select"
            >
              <option value="az">Sort: A–Z</option>
              <option value="za">Sort: Z–A</option>
              <option value="practiced">Sort: Most practiced</option>
            </select>
          ) : null}

          <button
            type="button"
            className={`tech-pack-trigger ${controller.studyPackItems.length > 0 ? 'has-items' : ''}`}
            onClick={onOpenStudyPack}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden />
            Study Pack ({controller.studyPackItems.length})
          </button>
        </div>
      </div>

      <div className="tech-command-count" role="status">
        {countLabel(filteredSkills.length, 'topic')} shown
      </div>
      {filteredSkills.length === 0 ? (
        <div className="tech-command-empty">
          <p className="text-sm font-medium text-ink">No matching topics in this view.</p>
          <p className="mt-1 text-xs text-ink3">
            {viewMode === 'starred'
              ? 'Click the star icon on any topic card to build your personal focus list.'
              : viewMode === 'progress'
                ? 'Mark a topic as Studying or Mastered, or finish a quiz to track readiness here.'
                : 'Try clearing your filter or switching to All domains.'}
          </p>
          <button
            type="button"
            className="tech-related-chip mt-3"
            onClick={() => {
              setInlineQuery('');
              setViewMode('grouped');
              setDomain('all');
            }}
          >
            Reset view
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        <div className="space-y-5">
          {orderedGroups.map((group, groupIndex) => {
            const catId = group.category?.id ?? 'other';
            const masteredInGroup = group.items.filter(
              (s) => controller.skillStateById.get(s.id)?.mastery === 'mastered',
            ).length;
            return (
              <section
                key={catId}
                className={`tech-category-folder ${dragCategoryId === catId ? 'is-dragging' : ''}`}
                aria-roledescription="sortable"
                draggable
                onDragStart={() => setDragCategoryId(catId)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropCategory(catId)}
                onDragEnd={() => setDragCategoryId(null)}
              >
                <div className="tech-category-folder__tab">
                  <span className="tech-category-folder__grip" aria-hidden title="Drag to reorder">
                    <GripVertical className="h-3.5 w-3.5" />
                  </span>
                  <TechCategoryIcon lucideName={group.category?.icon} size="xs" />
                  <span className="tech-category-folder__title">
                    {group.category?.title ?? 'Other'}
                  </span>
                  <span className="tech-category-folder__count">
                    {masteredInGroup > 0
                      ? `${masteredInGroup}/${group.items.length} mastered`
                      : countLabel(group.items.length, 'topic')}
                  </span>
                  <div className="tech-category-folder__reorder">
                    <button
                      type="button"
                      disabled={groupIndex === 0}
                      aria-label={`Move ${group.category?.title ?? 'category'} up`}
                      onClick={() => moveCategory(catId, -1)}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={groupIndex === orderedGroups.length - 1}
                      aria-label={`Move ${group.category?.title ?? 'category'} down`}
                      onClick={() => moveCategory(catId, 1)}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="tech-category-folder__body">
                  <div className="tech-topic-grid">{group.items.map(renderCard)}</div>
                </div>
              </section>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <TechCommandTable
          skills={flatSkills}
          controller={controller}
          resumeSkillIds={resumeSkillIds}
          onSelectSkill={onSelectSkill}
          onOpenInterviewBank={onOpenInterviewBank}
        />
      ) : (
        <div className="tech-topic-grid">{flatSkills.map(renderCard)}</div>
      )}
    </div>
  );
}
