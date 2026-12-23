/**
 * Slash Command Menu Component
 * Dropdown menu for inserting different block types — Notion-style world-class UX
 */

import React, { useEffect, useRef, useCallback } from 'react';
import { SearchIcon, TerminalIcon } from 'lucide-react';
import { getMenuCategories } from './slashMenuItems';

/**
 * Slash Menu Component
 */
interface SlashMenuProps {
  /** The listbox's id; its options are `${id}-item-${index}`. */
  id: string;
  /** The block being typed in: focus stays there while the menu is open. */
  owner?: () => HTMLElement | null;
  isOpen: boolean;
  filter: string;
  selectedIndex: number;
  position: { top: number; left: number } | null;
  onSelect: (item: import('./slashMenuItems').SlashMenuItem) => void;
  onIndexChange: (index: number) => void;
  /** Also offer the plugins registered for this editor scope. */
  scope?: string | undefined;
  /** Only these block types are offered (the host can't save the rest). */
  allowedTypes?: readonly string[] | undefined;
}

/**
 * Clamp the menu position so it never overflows the viewport.
 * Assumes the menu is ~384px wide and ~384px tall (max-h).
 */
const clampPosition = (
  top: number,
  left: number,
  menuWidth = 320,
  menuHeight = 384,
): { top: number; left: number } => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const effectiveHeight = Math.min(menuHeight, Math.max(220, vh - 24));
  return {
    top: Math.max(8, Math.min(top, Math.max(8, vh - effectiveHeight - 12))),
    left: Math.max(8, Math.min(left, Math.max(8, vw - menuWidth - 12))),
  };
};

const SlashMenu = ({
  id,
  owner,
  isOpen,
  filter,
  selectedIndex,
  position,
  onSelect,
  onIndexChange,
  scope,
  allowedTypes,
}: SlashMenuProps) => {
  const listRef = useRef<HTMLDivElement | null>(null);
  // Use a Map keyed by global index so refs are naturally cleaned up each render cycle
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Scroll selected item into view
  useEffect(() => {
    const el = itemRefs.current.get(selectedIndex);
    if (el && listRef.current) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  // Focus stays in the block while the arrows move the selection: the block
  // names the list and its current option, or a screen reader announces nothing.
  useEffect(() => {
    const el = isOpen ? owner?.() : null;
    if (!el) return;
    const active = listRef.current?.querySelector('[role="option"][aria-selected="true"]');
    el.setAttribute('aria-controls', id);
    el.setAttribute('aria-autocomplete', 'list');
    if (active?.id) el.setAttribute('aria-activedescendant', active.id);
    return () => {
      el.removeAttribute('aria-controls');
      el.removeAttribute('aria-autocomplete');
      el.removeAttribute('aria-activedescendant');
    };
  });

  // Clear stale refs whenever the filter changes (items may shift)
  useEffect(() => {
    itemRefs.current.clear();
  }, [filter]);

  const setItemRef = useCallback((index: number, el: HTMLButtonElement | null) => {
    if (el) {
      itemRefs.current.set(index, el);
    } else {
      itemRefs.current.delete(index);
    }
  }, []);

  if (!isOpen || !position) return null;

  // Walk the registry once per render and derive everything from this single result.
  // Avoids a redundant second getMenuCategories() walk and the divergence window
  // that arose when filteredItems and the rendered list came from independent calls.
  const lowerFilter = filter.toLowerCase();
  const categories = getMenuCategories(scope, allowedTypes);
  const allItems = categories.flatMap((c) => c.items);
  const filteredItems = filter
    ? allItems.filter((item) => item.label.toLowerCase().includes(lowerFilter))
    : allItems;
  // Bug 21/22: indexOf fails when items come from separate getMenuCategories() calls
  // (different object references). Use a type→index map built from the same filteredItems array.
  const filteredIndexByType = new Map(filteredItems.map((item, i) => [item.type, i]));
  const clamped = clampPosition(position.top, position.left);

  return (
    <div
      data-slash-menu
      ref={listRef}
      id={id}
      role="listbox"
      aria-label="Block type picker"
      onPointerDown={(e) => e.stopPropagation()}
      className="nodrag fixed z-[200] w-80 max-h-[min(24rem,70vh)] overflow-hidden flex flex-col rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-950 shadow-2xl shadow-slate-200/50 dark:shadow-black/30 animate-in fade-in zoom-in-95 duration-150 ring-1 ring-slate-100/80 dark:ring-slate-800/50"
      style={{
        top: clamped.top,
        left: clamped.left,
      }}
    >
      <div className="sticky top-0 shrink-0 bg-white/98 dark:bg-slate-950/98 border-b border-slate-100 dark:border-slate-800 p-2.5 backdrop-blur-sm z-10">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/80 rounded-lg px-2.5 py-2">
          <SearchIcon className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate flex-1 min-w-0">
            {filter ? (
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                &quot;{filter}&quot;
              </span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">Type to filter blocks...</span>
            )}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800/80 text-[10px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
              ↑↓
            </kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800/80 text-[10px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
              ↵
            </kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800/80 text-[10px] font-mono text-slate-500 dark:text-slate-400">
              Esc
            </kbd>
          </div>
        </div>
      </div>
      <div className="overflow-y-auto flex-1 min-h-0 p-2 space-y-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
        {filteredItems.length === 0 ? (
          <div className="text-sm text-slate-500 dark:text-slate-400 px-4 py-10 text-center font-medium flex flex-col items-center gap-3">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/50">
              <SearchIcon className="w-6 h-6 text-slate-300 dark:text-slate-600" />
            </div>
            <p>No blocks match &quot;{filter}&quot;</p>
            <p className="text-xs font-normal text-slate-400 dark:text-slate-500">
              Try a different search or press Esc to close
            </p>
          </div>
        ) : (
          categories.map((category) => {
            const categoryItems = category.items.filter((item) =>
              item.label.toLowerCase().includes(lowerFilter),
            );
            if (categoryItems.length === 0) return null;

            return (
              <div key={category.label} className="mb-2 last:mb-0">
                <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-3 py-1.5 uppercase tracking-wider">
                  {category.label}
                </div>
                {categoryItems.map((item) => {
                  const globalIndex = filteredIndexByType.get(item.type) ?? -1;
                  const isSelected = globalIndex === selectedIndex;
                  return (
                    <button
                      key={item.type}
                      id={`${id}-item-${globalIndex}`}
                      ref={(el) => setItemRef(globalIndex, el)}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isSelected}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-100 text-start group ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 ring-1 ring-blue-200/50 dark:ring-blue-800/50'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onSelect(item)}
                      onMouseEnter={() => onIndexChange(globalIndex)}
                    >
                      <div
                        className={`shrink-0 p-1.5 rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-700 shadow-sm text-blue-600 dark:text-blue-400'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 group-hover:border-slate-300 dark:group-hover:border-slate-600'
                        }`}
                      >
                        {item.icon ? (
                          typeof item.icon === 'function' ||
                          (typeof item.icon === 'object' && 'render' in item.icon) ? (
                            <item.icon className="w-4 h-4" />
                          ) : React.isValidElement(item.icon) ? (
                            item.icon
                          ) : (
                            <TerminalIcon className="w-4 h-4" />
                          )
                        ) : (
                          <TerminalIcon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold leading-tight">{item.label}</div>
                        <div
                          className={`text-[11px] truncate leading-snug mt-0.5 ${
                            isSelected
                              ? 'text-blue-600/80 dark:text-blue-400/80'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default SlashMenu;
