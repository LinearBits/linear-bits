import { useEffect, useId, useRef, useState } from 'react';
import { PinIcon, PinOffIcon, SearchIcon, XIcon } from 'lucide-react';
import { TextInput } from '@linearbits/design/ui/formControls';
import type { AppSidebarPrefs } from '@/store/user-prefs/appSidebarPrefs';
import { useLearnHeaderDestinations } from '@/shell/learnHeaderDestinations';
import { NavRow, TreeNode } from './appSidebarTree';
import type { NavItem } from './navItems';
import { useLearnPages } from './useLearnPages';

export function LearnPageFinder({
  prefs,
  patchPrefs,
}: {
  prefs: AppSidebarPrefs;
  patchPrefs: (patch: Partial<AppSidebarPrefs>) => void;
}) {
  const pages = useLearnPages();
  const headerIds = useLearnHeaderDestinations();
  const { pinnedPages, recentPages } = prefs;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const activeId = [...pages.values()].find((page) => page.active)?.id;

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  if (!pages.size) return null;
  const term = query.trim().toLowerCase();
  const pinned = pinnedPages
    .filter((id) => open || !headerIds.has(id))
    .flatMap((id) => pages.get(id) ?? []);
  const recent = recentPages
    .filter((id) => !pinnedPages.includes(id) && id !== activeId)
    .flatMap((id) => pages.get(id) ?? []);
  const matches = [...pages.values()].filter((item) =>
    [item.label, item.description, item.menuGroup].some((value) =>
      value?.toLowerCase().includes(term),
    ),
  );
  const close = () => {
    setOpen(false);
    setQuery('');
    toggle.current?.focus();
  };
  const navigate = (item: NavItem) => {
    setQuery('');
    setOpen(false);
    item.onSelect();
  };

  function rows(items: NavItem[]) {
    return items.map((item) => {
      const pinned = pinnedPages.includes(item.id);
      const action = pinned ? 'Unpin' : 'Pin';
      const Icon = pinned ? PinOffIcon : PinIcon;
      return (
        <TreeNode key={item.id} depth={0}>
          <NavRow item={{ ...item, onSelect: () => navigate(item) }} />
          <button
            type="button"
            tabIndex={0}
            className="learn-page-finder__action"
            aria-label={`${action} ${item.label}`}
            title={`${action} ${item.label}`}
            onClick={() => {
              patchPrefs({
                pinnedPages: pinned
                  ? pinnedPages.filter((id) => id !== item.id)
                  : [item.id, ...pinnedPages],
              });
            }}
          >
            <Icon aria-hidden size={14} />
          </button>
        </TreeNode>
      );
    });
  }

  return (
    <div
      className="learn-page-finder"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        tabIndex={0}
        className="learn-page-finder__toggle"
        aria-expanded={open}
        aria-controls={resultsId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <SearchIcon aria-hidden size={15} />
        Find a page
        {open && <XIcon aria-hidden size={14} className="ms-auto" />}
      </button>
      <div ref={results} id={resultsId}>
        {open && (
          <TextInput
            ref={input}
            type="search"
            aria-label="Search Learn pages"
            placeholder="Page or topic"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches.length === 1 && !event.nativeEvent.isComposing) {
                event.preventDefault();
                results.current?.querySelector<HTMLElement>('[data-sidebar-destination]')?.click();
              }
            }}
          />
        )}
        {term ? (
          matches.length ? (
            rows(matches)
          ) : (
            <p role="status">No matching pages</p>
          )
        ) : (
          <>
            {pinned.length > 0 && (
              <div role="group" aria-label="Pinned pages">
                <p>Pinned</p>
                {rows(pinned)}
              </div>
            )}
            {open && recent.length > 0 && (
              <div role="group" aria-label="Recent pages">
                <p>Recent</p>
                {rows(recent)}
              </div>
            )}
            {open && (
              <div role="group" aria-label="Learn pages">
                <p>Pages</p>
                {rows(
                  matches.filter(
                    (item) => !pinnedPages.includes(item.id) && !recent.includes(item),
                  ),
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
