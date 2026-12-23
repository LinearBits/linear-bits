// Compact tree index for the Tech Encyclopedia.
//
// 73 entries across 11 categories only stays scannable if a row is one line:
// collapsible category nodes over dense leaves, with roving arrow-key
// navigation (↑↓ walk, →← open/close) the way a file tree behaves. Collapse
// state persists so the rail reads the same on the next visit.

import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import {
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CloudIcon,
  Code2Icon,
  DatabaseIcon,
  LayersIcon,
  LibraryIcon,
  LightbulbIcon,
  PackageIcon,
  SearchIcon,
  ServerIcon,
  WrenchIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import type { TechSkillCategoryDef, TechSkillDef, TechSkillKind } from '@/content/techSkills.data';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { TechCategoryIcon, TechSkillIcon } from './TechSkillIcon';
import { matchRange } from './techSearch';
import { nodeIdOf, useCollapsedTreeState } from './useCollapsedTreeState';

export type TechTreeGroup = {
  category: TechSkillCategoryDef | undefined;
  items: TechSkillDef[];
};

export type TechKindFilter = TechSkillKind | 'all';

const KIND_FILTERS: { id: TechKindFilter; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'All', icon: LayersIcon },
  { id: 'language', label: 'Languages', icon: Code2Icon },
  { id: 'framework', label: 'Frameworks', icon: PackageIcon },
  { id: 'library', label: 'Libraries', icon: LibraryIcon },
  { id: 'tool', label: 'Tools', icon: WrenchIcon },
  { id: 'platform', label: 'Platforms', icon: ServerIcon },
  { id: 'cloud', label: 'Cloud', icon: CloudIcon },
  { id: 'database', label: 'Databases', icon: DatabaseIcon },
  { id: 'concept', label: 'Concepts', icon: LightbulbIcon },
];

export function TechSkillTree({
  groups,
  skillCount,
  categoryCount,
  query,
  onQueryChange,
  kindFilter,
  onKindFilterChange,
  selectedId,
  onSelect,
  onResetFilters,
  searchRef,
  resumeSkillIds,
  dueBySkillId,
  className,
}: {
  groups: readonly TechTreeGroup[];
  skillCount: number;
  categoryCount: number;
  query: string;
  onQueryChange: (value: string) => void;
  kindFilter: TechKindFilter;
  onKindFilterChange: (kind: TechKindFilter) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  onResetFilters: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
  resumeSkillIds?: ReadonlySet<string> | undefined;
  /** Topics with questions waiting for review. */
  dueBySkillId?: ReadonlyMap<string, number> | undefined;
  className?: string | undefined;
}) {
  const treeRef = useRef<HTMLDivElement>(null);
  // A search is a request to see the hits — collapsed nodes open for the duration.
  const searching = query.trim().length > 0;
  const hasFilters = searching || kindFilter !== 'all';
  const activeKind = KIND_FILTERS.find((k) => k.id === kindFilter);

  const { collapsed, isOpen, toggleNode, toggleAll, allCollapsed } = useCollapsedTreeState(
    groups,
    selectedId,
    searching,
  );

  // `collapsed` stays in the deps though the effect body never reads it: the
  // hook reveals a deep-linked row's branch on its OWN later render, and the
  // revealed row is still `hidden` (not scrollable into view) on this effect's
  // first run — it must re-fire once that reveal actually lands.
  useEffect(() => {
    if (!selectedId) return;
    treeRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId, groups, collapsed]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'Escape'];
    const jumpToHit = event.key === 'Enter' && searching && event.target === searchRef.current;
    if (!keys.includes(event.key) && !jumpToHit) return;
    if (event.key === 'Escape') {
      if (event.target === searchRef.current && !query) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.target === searchRef.current) onQueryChange('');
      searchRef.current?.focus?.();
      return;
    }
    // Home/End belong to the caret while typing a search.
    if ((event.key === 'Home' || event.key === 'End') && isEditableTarget(event.target)) return;
    // A collapsed branch's leaves are `hidden` and cannot take focus; walking
    // onto one left the arrows stuck on that branch's header.
    const nodes = Array.from(
      treeRef.current?.querySelectorAll<HTMLButtonElement>('[data-tree-item]') ?? [],
    ).filter((node) => !node.closest('[hidden]'));
    if (nodes.length === 0) return;
    if (jumpToHit) {
      const hit = nodes.find((node) => node.dataset.treeItem === 'leaf');
      if (!hit) return;
      event.preventDefault();
      event.stopPropagation();
      hit.focus();
      hit.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    const current = nodes.findIndex((node) => node === document.activeElement);

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const node = current === -1 ? undefined : nodes[current];
      if (!node) return;
      event.preventDefault();
      const groupId = node.dataset.nodeId ?? '';
      const isBranch = node.dataset.treeItem === 'branch';
      const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
      if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
        if (isBranch && !isOpen(groupId)) toggleNode(groupId);
        else nodes[current + 1]?.focus?.();
        return;
      }
      if (isBranch) {
        if (isOpen(groupId)) toggleNode(groupId);
        return;
      }
      for (let i = current - 1; i >= 0; i -= 1) {
        if (nodes[i]?.dataset.treeItem === 'branch') {
          nodes[i]?.focus?.();
          return;
        }
      }
      return;
    }

    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? nodes.length - 1
          : current === -1
            ? step === 1
              ? 0
              : nodes.length - 1
            : Math.min(nodes.length - 1, Math.max(0, current + step));
    const next = nodes[nextIndex];
    next?.focus?.();
    next?.scrollIntoView?.({ block: 'nearest' });
  };

  return (
    <aside
      id="tech-skill-index"
      onKeyDown={onKeyDown}
      className={cn('tech-tree', className)}
      aria-label="Skill index"
    >
      <div className="tech-tree__identity">
        <span className="tech-tree__identity-icon" aria-hidden>
          <LibraryIcon size={16} />
        </span>
        <h2>Skill index</h2>
      </div>
      {/* The page tour opens here, so only once the knowledge base has loaded —
          an unavailable catalog still renders this rail, empty. */}
      <div
        className="tech-tree__search"
        {...(categoryCount > 0 ? tourAnchor(TOUR_ANCHORS.techSearch) : {})}
      >
        <SearchIcon className="tech-tree__search-icon" aria-hidden />
        <input
          ref={searchRef}
          enterKeyHint="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label="Search skills, tools, concepts"
          aria-keyshortcuts="/"
          placeholder="Search skills…"
          className="tech-tree__input"
        />
        {searching ? (
          <button
            tabIndex={0}
            type="button"
            className="tech-tree__search-clear"
            aria-label="Clear search"
            onClick={() => {
              onQueryChange('');
              searchRef.current?.focus?.();
            }}
          >
            <XIcon className="h-3 w-3" aria-hidden />
          </button>
        ) : (
          <kbd className="tech-kbd tech-tree__search-kbd">/</kbd>
        )}
      </div>

      <div className="tech-tree__filters" role="group" aria-label="Filter by kind">
        {KIND_FILTERS.map((k) => {
          const KindIcon = k.icon;
          return (
            <button
              tabIndex={0}
              key={k.id}
              type="button"
              aria-pressed={kindFilter === k.id}
              aria-label={`Show ${k.label.toLowerCase()}`}
              title={k.label}
              onClick={() => onKindFilterChange(k.id)}
              className={cn('tech-tree__filter', kindFilter === k.id && 'is-active')}
            >
              <KindIcon className="h-3.5 w-3.5" aria-hidden />
              <span className="tech-tree__kind-label">{k.label}</span>
            </button>
          );
        })}
      </div>

      <div className="tech-tree__meta">
        <span className="tech-tree__count" role="status">
          <strong>{skillCount}</strong> {skillCount === 1 ? 'topic' : 'topics'}
          {activeKind && activeKind.id !== 'all' ? ` · ${activeKind.label.toLowerCase()}` : ''}
        </span>
        {hasFilters ? (
          <button
            tabIndex={0}
            type="button"
            className="tech-tree__meta-action"
            onClick={onResetFilters}
          >
            Clear
          </button>
        ) : (
          <span className="tech-tree__dim">{categoryCount} categories</span>
        )}
        {!searching && groups.length > 0 ? (
          <button
            tabIndex={0}
            type="button"
            className="tech-tree__icon-action"
            onClick={toggleAll}
            aria-label={allCollapsed ? 'Expand all categories' : 'Collapse all categories'}
            title={allCollapsed ? 'Expand all' : 'Collapse all'}
          >
            {allCollapsed ? (
              <ChevronsUpDownIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ChevronsDownUpIcon className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
        ) : null}
      </div>

      <div ref={treeRef} className="tech-tree__scroll" {...tourAnchor(TOUR_ANCHORS.techIndex)}>
        {groups.length === 0 && (
          <div className="tech-tree__empty">
            <SearchIcon className="mx-auto mb-2 h-5 w-5 text-ink3 opacity-50" aria-hidden />
            <p className="text-sm text-ink3">No matches.</p>
            <button
              tabIndex={0}
              type="button"
              onClick={onResetFilters}
              className="mt-2 text-xs text-accent hover:underline"
            >
              Reset filters
            </button>
          </div>
        )}
        {groups.map((group) => {
          const id = nodeIdOf(group);
          const open = isOpen(id);
          const owns = group.items.some((item) => item.id === selectedId);
          return (
            <section key={id} className="tech-tree__node">
              <h3 className="tech-tree__branch-heading">
                <button
                  tabIndex={0}
                  type="button"
                  data-tree-item="branch"
                  data-node-id={id}
                  aria-expanded={open}
                  aria-controls={`tech-tree-children-${id}`}
                  aria-label={group.category?.title ?? 'Other'}
                  onClick={() => toggleNode(id)}
                  className={cn('tech-tree__branch', owns && !open && 'has-active')}
                >
                  <ChevronRightIcon
                    className={cn('tech-tree__chevron', open && 'is-open')}
                    aria-hidden
                  />
                  <TechCategoryIcon
                    lucideName={group.category?.icon}
                    size="xs"
                    className="tech-tree__branch-icon"
                  />
                  <span className="tech-tree__branch-title">
                    {group.category?.title ?? 'Other'}
                  </span>
                  <span aria-hidden className="tech-tree__branch-count">
                    {group.items.length}
                  </span>
                </button>
              </h3>
              <ul id={`tech-tree-children-${id}`} className="tech-tree__children" hidden={!open}>
                {group.items.map((s) => (
                  <li key={`${id}:${s.id}`}>
                    <button
                      tabIndex={0}
                      type="button"
                      data-tree-item="leaf"
                      data-node-id={id}
                      data-active={selectedId === s.id ? 'true' : undefined}
                      aria-label={`${s.name}, ${s.kind}${
                        dueBySkillId?.has(s.id)
                          ? `, ${countLabel(dueBySkillId.get(s.id) ?? 0, 'question')} due`
                          : ''
                      }`}
                      aria-current={selectedId === s.id ? 'page' : undefined}
                      title={s.summary}
                      onClick={() => onSelect(s.id)}
                      className={cn('tech-tree__leaf', selectedId === s.id && 'is-active')}
                    >
                      <TechSkillIcon
                        skillId={s.id}
                        lucideName={s.icon}
                        size="2xs"
                        className="tech-tree__leaf-mark"
                      />
                      <span className="tech-tree__leaf-name">
                        <Highlight text={s.name} query={query} />
                      </span>
                      {resumeSkillIds?.has(s.id) ? (
                        <span
                          className="tech-tree__resume-dot"
                          title="Matched on your parsed resume"
                          aria-label="On resume"
                        />
                      ) : null}
                      {dueBySkillId?.has(s.id) ? (
                        <span
                          className="tech-tree__due"
                          title={`${countLabel(dueBySkillId.get(s.id) ?? 0, 'question')} due`}
                          aria-hidden
                        >
                          {dueBySkillId.get(s.id)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </aside>
  );
}

/** Wrap the matched slice of `text` so scanning a filtered list stays fast. */
function Highlight({ text, query }: { text: string; query: string }) {
  const range = matchRange(text, query);
  if (!range) return <>{text}</>;
  const [start, end] = range;
  return (
    <>
      {text.slice(0, start)}
      <mark className="tech-mark">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}
