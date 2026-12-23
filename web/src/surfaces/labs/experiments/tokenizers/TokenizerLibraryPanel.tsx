import { useState } from 'react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FlaskConicalIcon,
  NetworkIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  ScanTextIcon,
} from 'lucide-react';
import { TOKENIZERS, TOKENIZER_GROUPS } from './tokenizers';
import type { LibraryNodeData } from './tokenizerLabTypes';

export function LibraryPanel({
  selectedId,
  onSelect,
  collapsed,
  onToggle,
}: LibraryNodeData & { collapsed: boolean; onToggle: () => void }) {
  const [treeOpen, setTreeOpen] = useState(true);
  const [tokenizersOpen, setTokenizersOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(TOKENIZER_GROUPS.map((group) => group.id)),
  );

  const toggleGroup = (groupId: string) => {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  if (collapsed) {
    return (
      <button
        tabIndex={0}
        type="button"
        className="experiment-library-open"
        onClick={onToggle}
        aria-label="Open experiment library"
      >
        <FlaskConicalIcon />
        <PanelLeftOpenIcon />
      </button>
    );
  }

  return (
    <aside className="experiment-node experiment-library-node" aria-label="Experiment library">
      <div className="experiment-library-brand">
        <span className="experiment-library-mark" aria-hidden="true">
          <FlaskConicalIcon />
        </span>
        <span>
          <span className="experiment-overline">Workspace</span>
          <strong>Experiment Project</strong>
        </span>
        <button
          tabIndex={0}
          type="button"
          className="experiment-library-close"
          onClick={onToggle}
          aria-label="Collapse experiment library"
        >
          <PanelLeftCloseIcon />
        </button>
      </div>

      <div className="experiment-library-status">
        <span className="experiment-live-dot" aria-hidden="true" />
        Interactive lab
        <span>{Object.keys(TOKENIZERS).length} simulations</span>
      </div>

      <nav className="experiment-tree nowheel nodrag" aria-label="Experiment tree">
        <button
          tabIndex={0}
          type="button"
          className="experiment-tree-row experiment-tree-root"
          onClick={() => setTreeOpen((open) => !open)}
          aria-expanded={treeOpen}
        >
          {treeOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
          <FlaskConicalIcon />
          <span>Experiments</span>
        </button>

        {treeOpen ? (
          <div className="experiment-tree-branch">
            <button
              tabIndex={0}
              type="button"
              className="experiment-tree-row experiment-tree-category"
              onClick={() => setTokenizersOpen((open) => !open)}
              aria-expanded={tokenizersOpen}
            >
              {tokenizersOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
              <ScanTextIcon />
              <span>Tokenizers</span>
              <span className="experiment-count">{Object.keys(TOKENIZERS).length}</span>
            </button>

            {tokenizersOpen ? (
              <div className="experiment-tree-groups">
                {TOKENIZER_GROUPS.map((group) => {
                  const open = openGroups.has(group.id);
                  return (
                    <section key={group.id} className="experiment-tree-group">
                      <button
                        tabIndex={0}
                        type="button"
                        className="experiment-tree-row experiment-tree-group-button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={open}
                      >
                        {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                        <span>
                          <strong>{group.label}</strong>
                          <small>{group.eyebrow}</small>
                        </span>
                      </button>
                      {open ? (
                        <div className="experiment-tree-items">
                          {group.items.map((id) => {
                            const definition = TOKENIZERS[id];
                            const Icon = definition.icon;
                            const selected = selectedId === id;
                            return (
                              <button
                                tabIndex={0}
                                key={id}
                                type="button"
                                className="experiment-tree-item"
                                data-active={selected ? 'true' : 'false'}
                                aria-pressed={selected}
                                onClick={() => onSelect(id)}
                              >
                                <Icon />
                                <span>{definition.shortLabel}</span>
                                {selected ? <span className="experiment-active-pip" /> : null}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </nav>

      <div className="experiment-library-footer">
        <NetworkIcon aria-hidden="true" />
        <span>
          Select a tokenizer
          <small>The graph rebuilds instantly.</small>
        </span>
      </div>
    </aside>
  );
}
