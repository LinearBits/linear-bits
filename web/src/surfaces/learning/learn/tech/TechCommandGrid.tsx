import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  FileTextIcon,
  GripVerticalIcon,
  LayoutGridIcon,
  ListIcon,
  SearchIcon,
  StarIcon,
  Table2Icon,
  XIcon,
} from 'lucide-react';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import type { TechPrepController } from './useTechPrepController';
import {
  applyCategoryOrder,
  filterSkillsByDomain,
  groupByCategory,
  mergeVisibleOrder,
  reorderCategoryIds,
  TECH_DOMAIN_PRESETS,
  type TechDomainPresetId,
} from './techPrepModel';
import { TechCategoryIcon } from './TechSkillIcon';
import { TechTopicCard } from './TechTopicCard';
import { DueReviews } from './prep/DueReviews';
import { StudyGuideShelf } from './prep/StudyGuideShelf';
import { topicQuestionIds, type dueByTopic } from './prep/prepQuestions';
import { countRecall, type TopicReviewCards } from './prep/topicReviewCards';
import { topicGuideSummary } from './prep/topicGuides';
import { searchSkills } from './techSearch';
import { countLabel } from '@/lib/utils/plural';
import { TechCommandTable, type FlatSortMode, type GridViewMode } from './TechCommandParts';

export function TechCommandGrid({
  skills,
  categories,
  controller,
  cards,
  dueTopics,
  resumeSkillIds,
  onSelectSkill,
  onReviewDue,
  onOpenInterviewBank,
}: {
  skills: readonly TechSkillDef[];
  categories: readonly TechSkillCategoryDef[];
  controller: TechPrepController;
  cards: TopicReviewCards;
  dueTopics: ReturnType<typeof dueByTopic>;
  resumeSkillIds?: ReadonlySet<string> | undefined;
  onSelectSkill: (skillId: string) => void;
  onReviewDue: () => void;
  onOpenInterviewBank?: ((skillIds?: string[]) => void) | undefined;
}) {
  const [domain, setDomain] = useState<TechDomainPresetId>('full-stack');
  const [viewMode, setViewMode] = useState<GridViewMode>('grouped');
  const [flatSort, setFlatSort] = useState<FlatSortMode>('az');
  const [studyFilter, setStudyFilter] = useState<'all' | 'due' | 'guided' | 'fresh'>('all');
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

  const recallBySkill = useMemo(
    () => new Map(skills.map((skill) => [skill.id, countRecall(topicQuestionIds(skill), cards)])),
    [skills, cards],
  );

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
  const layoutSkills =
    viewMode === 'starred' || viewMode === 'progress' || viewMode === 'resume'
      ? matches[viewMode]
      : matches.all;

  const studyMatches = useMemo(
    () => ({
      all: layoutSkills,
      due: layoutSkills.filter(({ id }) => recallBySkill.get(id)?.due),
      guided: layoutSkills.filter(({ id }) => topicGuideSummary(id)),
      fresh: layoutSkills.filter(({ id }) => {
        const recall = recallBySkill.get(id);
        return recall && recall.total > 0 && recall.total === recall.fresh;
      }),
    }),
    [layoutSkills, recallBySkill],
  );
  const filteredSkills = studyMatches[studyFilter];

  const orderedGroups = useMemo(() => {
    const allowed = TECH_DOMAIN_PRESETS.find((preset) => preset.id === domain)?.categoryIds;
    const visibleCategories = allowed
      ? categories.filter(({ id }) => allowed.includes(id))
      : categories;
    return applyCategoryOrder(
      groupByCategory(filteredSkills, visibleCategories),
      controller.categoryOrder,
    );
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

  const saveVisibleOrder = (visibleIds: readonly string[]) => {
    const everyGroup = categories.map((category) => ({ category, items: [] }));
    const fullOrder = applyCategoryOrder(everyGroup, controller.categoryOrder).map(
      (group) => group.category.id,
    );
    controller.setCategoryOrder(mergeVisibleOrder(fullOrder, visibleIds));
  };

  const moveCategory = (catId: string, delta: -1 | 1) => {
    const currentIds = orderedGroups
      .map((g) => g.category?.id)
      .filter((id): id is string => Boolean(id));
    const idx = currentIds.indexOf(catId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= currentIds.length) return;
    saveVisibleOrder(reorderCategoryIds(currentIds, catId, currentIds[targetIdx]!));
  };

  const handleDropCategory = (targetCatId: string) => {
    if (!dragCategoryId || dragCategoryId === targetCatId) {
      setDragCategoryId(null);
      return;
    }
    const currentIds = orderedGroups
      .map((g) => g.category?.id)
      .filter((id): id is string => Boolean(id));
    saveVisibleOrder(reorderCategoryIds(currentIds, dragCategoryId, targetCatId));
    setDragCategoryId(null);
  };

  const renderCard = (skill: TechSkillDef) => (
    <TechTopicCard
      key={skill.id}
      skill={skill}
      counts={recallBySkill.get(skill.id) ?? countRecall([], cards)}
      controller={controller}
      inPack={studyPackSkillIds.has(skill.id)}
      onResume={Boolean(resumeSkillIds?.has(skill.id))}
      onOpen={() => onSelectSkill(skill.id)}
    />
  );

  return (
    <div className="tech-command-grid">
      <DueReviews topics={dueTopics} onReview={onReviewDue} />
      <StudyGuideShelf skills={skills} cards={cards} onOpen={onSelectSkill} />

      <h2 className="tech-command-title">Browse topics</h2>
      <div className="tech-domain-pills" role="group" aria-label="Engineering domains">
        {TECH_DOMAIN_PRESETS.map((preset) => {
          const active = domain === preset.id;
          return (
            <button
              tabIndex={0}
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
          <SearchIcon className="tech-command-search__icon h-3.5 w-3.5" aria-hidden />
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
              tabIndex={0}
              type="button"
              className="tech-command-search__clear"
              aria-label="Clear topic filter"
              onClick={() => {
                setInlineQuery('');
                searchRef.current?.focus();
              }}
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="tech-command-controls">
          <div className="tech-view-switch" role="group" aria-label="Topic layout">
            <button
              tabIndex={0}
              type="button"
              className={viewMode === 'grouped' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'grouped'}
              onClick={() => setViewMode('grouped')}
              title="Group by category"
            >
              <LayoutGridIcon className="h-3.5 w-3.5" aria-hidden />
              Grouped
            </button>
            <button
              tabIndex={0}
              type="button"
              className={viewMode === 'table' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              title="One line per topic"
            >
              <Table2Icon className="h-3.5 w-3.5" aria-hidden />
              Table
            </button>
            <button
              tabIndex={0}
              type="button"
              className={viewMode === 'flat' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'flat'}
              onClick={() => setViewMode('flat')}
              title="One sorted list"
            >
              <ListIcon className="h-3.5 w-3.5" aria-hidden />
              A–Z
            </button>
            {(resumeSkillIds?.size ?? 0) > 0 ? (
              <button
                tabIndex={0}
                type="button"
                className={viewMode === 'resume' ? 'is-active' : undefined}
                aria-pressed={viewMode === 'resume'}
                onClick={() => setViewMode('resume')}
              >
                <FileTextIcon className="h-3.5 w-3.5" aria-hidden />
                On Resume ({matches.resume.length})
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={viewMode === 'starred' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'starred'}
              onClick={() => setViewMode('starred')}
            >
              <StarIcon className="h-3.5 w-3.5" aria-hidden />
              Starred ({matches.starred.length})
            </button>
            <button
              tabIndex={0}
              type="button"
              className={viewMode === 'progress' ? 'is-active' : undefined}
              aria-pressed={viewMode === 'progress'}
              onClick={() => setViewMode('progress')}
            >
              Active ({matches.progress.length})
            </button>
          </div>

          <select
            aria-label="Filter by study needs"
            value={studyFilter}
            onChange={(event) => setStudyFilter(event.target.value as typeof studyFilter)}
            className="tech-command-select"
          >
            <option value="all">All topics ({studyMatches.all.length})</option>
            <option value="due">Review due ({studyMatches.due.length})</option>
            <option value="guided">With guides ({studyMatches.guided.length})</option>
            <option value="fresh">Unpracticed ({studyMatches.fresh.length})</option>
          </select>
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
        </div>
      </div>

      <div className="tech-command-count" role="status">
        {countLabel(filteredSkills.length, 'topic')} shown
      </div>
      {filteredSkills.length === 0 ? (
        <div className="tech-command-empty">
          <p className="text-sm font-medium text-ink">No matching topics in this view.</p>
          <p className="mt-1 text-xs text-ink3">
            {studyFilter !== 'all'
              ? 'Choose another study filter or reset this view.'
              : viewMode === 'starred'
                ? 'Click the star icon on any topic card to build your personal focus list.'
                : viewMode === 'progress'
                  ? 'Mark a topic as Studying or Mastered, or finish a quiz to track readiness here.'
                  : 'Try clearing your filter or switching to All domains.'}
          </p>
          <button
            tabIndex={0}
            type="button"
            className="tech-related-chip mt-3"
            onClick={() => {
              setInlineQuery('');
              setStudyFilter('all');
              setViewMode('grouped');
              setDomain('all');
            }}
          >
            Reset view
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        <div className="space-y-8">
          {orderedGroups.map((group, groupIndex) => {
            const catId = group.category?.id ?? 'other';
            const masteredInGroup = group.items.filter(
              (s) => controller.skillStateById.get(s.id)?.mastery === 'mastered',
            ).length;
            return (
              <section
                key={catId}
                className={`tech-category-folder ${dragCategoryId === catId ? 'is-dragging' : ''}`}
                aria-labelledby={`tech-category-${catId}`}
                aria-roledescription="sortable"
                draggable={Boolean(group.category)}
                onDragStart={() => setDragCategoryId(catId)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => group.category && handleDropCategory(catId)}
                onDragEnd={() => setDragCategoryId(null)}
              >
                <div className="tech-category-folder__head">
                  <TechCategoryIcon lucideName={group.category?.icon} size="xs" />
                  <h3 id={`tech-category-${catId}`}>{group.category?.title ?? 'Other'}</h3>
                  <span className="tech-category-folder__count">
                    {masteredInGroup > 0
                      ? `${masteredInGroup}/${group.items.length} mastered`
                      : countLabel(group.items.length, 'topic')}
                  </span>
                  {group.category && (
                    <div className="tech-category-folder__reorder">
                      <span aria-hidden title="Drag to reorder">
                        <GripVerticalIcon className="size-4" />
                      </span>
                      <button
                        tabIndex={0}
                        type="button"
                        disabled={groupIndex === 0}
                        aria-label={`Move ${group.category?.title ?? 'category'} up`}
                        onClick={() => moveCategory(catId, -1)}
                      >
                        <ArrowUpIcon className="size-4" aria-hidden />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        disabled={!orderedGroups[groupIndex + 1]?.category}
                        aria-label={`Move ${group.category?.title ?? 'category'} down`}
                        onClick={() => moveCategory(catId, 1)}
                      >
                        <ArrowDownIcon className="size-4" aria-hidden />
                      </button>
                    </div>
                  )}
                </div>
                <div className="tech-topic-grid">{group.items.map(renderCard)}</div>
              </section>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <TechCommandTable
          skills={flatSkills}
          recallBySkill={recallBySkill}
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
