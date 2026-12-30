import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FlaskConicalIcon,
  LayoutGridIcon,
  MenuIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { LABS } from '@/surfaces/learning/learn/map/labsCourse';
import './ExperimentProjectSidebar.css';

type ExperimentLabId = (typeof LABS)[number]['id'];
export type ExperimentProjectId = 'hub' | ExperimentLabId;

export interface ExperimentProjectSidebarProps {
  activeId: ExperimentProjectId;
  onNavigate: (id: ExperimentProjectId) => void;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  className?: string;
}

const PROJECT_LABELS: Partial<Record<ExperimentLabId, string>> = {
  tokenizers: 'Tokenizer',
  algorithms: 'Algorithm Motion',
  'sql-sandbox': 'SQL Sandbox',
  design: 'Design Atlas',
  topology: 'Graph Topology',
  'topological-sort': 'Topological Sort',
  'memorize-array': 'Memorize Array',
  'memory-hub': 'Memory Hub',
  'memorize-dp': 'Memorize DP',
  'dp-mind-map': 'DP Mind Map',
  'chess-puzzle': 'Chess Tactics',
  'pattern-previews': 'Pattern Previews',
};

type ProjectItem = {
  id: ExperimentProjectId;
  label: string;
  meta: string;
  Icon: LucideIcon;
};

const PROJECTS: readonly ProjectItem[] = [
  {
    id: 'hub',
    label: 'All Experiments',
    meta: countLabel(LABS.length, 'project'),
    Icon: LayoutGridIcon,
  },
  ...LABS.map((lab) => ({
    id: lab.id,
    label: PROJECT_LABELS[lab.id] ?? lab.title,
    meta: lab.meta,
    Icon: courseIcon(lab.icon),
  })),
];

function ProjectLinks({
  activeId,
  onNavigate,
  label,
}: {
  activeId: ExperimentProjectId;
  onNavigate: (id: ExperimentProjectId) => void;
  label: string;
}) {
  const navRef = useRef<HTMLElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const nav = navRef.current;
      const item = activeItemRef.current;
      if (!nav || !item) return;
      const itemTop = item.offsetTop;
      const itemBottom = itemTop + item.offsetHeight;
      if (itemTop < nav.scrollTop) nav.scrollTop = itemTop;
      else if (itemBottom > nav.scrollTop + nav.clientHeight) {
        nav.scrollTop = itemBottom - nav.clientHeight;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  return (
    <nav ref={navRef} className="experiment-project-sidebar__nav" aria-label={label}>
      {PROJECTS.map(({ id, label: itemLabel, meta, Icon }, index) => {
        const active = activeId === id;
        return (
          <button
            tabIndex={0}
            key={id}
            ref={active ? activeItemRef : undefined}
            type="button"
            className="experiment-project-sidebar__item"
            data-active={active || undefined}
            aria-current={active ? 'page' : undefined}
            aria-label={itemLabel}
            onClick={() => onNavigate(id)}
          >
            <span className="experiment-project-sidebar__item-index" aria-hidden="true">
              {String(index).padStart(2, '0')}
            </span>
            <span className="experiment-project-sidebar__item-icon" aria-hidden="true">
              <Icon size={15} strokeWidth={1.7} />
            </span>
            <span className="experiment-project-sidebar__item-copy">
              <strong>{itemLabel}</strong>
              <small>{meta}</small>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function ExperimentProjectSidebar({
  activeId,
  onNavigate,
  collapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  className,
}: ExperimentProjectSidebarProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const flyoutTimerRef = useRef<number | null>(null);
  const drawerId = useId();
  const isCollapsed = collapsed ?? internalCollapsed;

  const openFlyout = () => {
    if (flyoutTimerRef.current !== null) {
      window.clearTimeout(flyoutTimerRef.current);
      flyoutTimerRef.current = null;
    }
    if (!isCollapsed) return;
    setHoverOpen(true);
  };

  const closeFlyout = () => {
    if (!isCollapsed) return;
    if (flyoutTimerRef.current !== null) window.clearTimeout(flyoutTimerRef.current);
    flyoutTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false);
    }, 120);
  };

  useEffect(() => {
    if (!isCollapsed) setHoverOpen(false);
    return () => {
      if (flyoutTimerRef.current !== null) {
        window.clearTimeout(flyoutTimerRef.current);
        flyoutTimerRef.current = null;
      }
    };
  }, [isCollapsed]);

  useFocusTrap(mobileOpen, drawerRef, {
    onEscape: () => setMobileOpen(false),
    initialFocusSelector: '[data-experiment-drawer-close]',
  });

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    if (collapsed === undefined) setInternalCollapsed(next);
    onCollapsedChange?.(next);
  };

  const navigate = (id: ExperimentProjectId) => {
    onNavigate(id);
    setMobileOpen(false);
    setHoverOpen(false);
  };

  return (
    <div
      className={cn('experiment-project-sidebar-shell', className)}
      data-collapsed={isCollapsed || undefined}
      data-flyout={isCollapsed && hoverOpen ? 'true' : undefined}
    >
      <aside
        className="experiment-project-sidebar"
        aria-label="Experiment project navigation"
        onMouseEnter={openFlyout}
        onMouseLeave={closeFlyout}
      >
        <header className="experiment-project-sidebar__header">
          <span className="experiment-project-sidebar__brand-icon" aria-hidden="true">
            <FlaskConicalIcon size={16} strokeWidth={1.7} />
          </span>
          <span className="experiment-project-sidebar__brand-copy">
            <small>Experiment Project</small>
            <strong>Canvas index</strong>
          </span>
          <button
            tabIndex={0}
            type="button"
            className="experiment-project-sidebar__collapse"
            aria-label={isCollapsed ? 'Expand experiment projects' : 'Collapse experiment projects'}
            aria-expanded={!isCollapsed}
            onClick={toggleCollapsed}
          >
            {isCollapsed ? <ChevronRightIcon size={14} /> : <ChevronLeftIcon size={14} />}
          </button>
        </header>

        <ProjectLinks activeId={activeId} onNavigate={navigate} label="Experiment projects" />

        <footer className="experiment-project-sidebar__footer">
          <span aria-hidden="true">{String(LABS.length).padStart(2, '0')}</span>
          <span className="experiment-project-sidebar__footer-copy">living systems</span>
        </footer>
      </aside>

      <button
        tabIndex={0}
        type="button"
        className="experiment-project-sidebar__mobile-trigger"
        aria-label="Open experiment projects"
        aria-haspopup="dialog"
        aria-controls={drawerId}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
      >
        <MenuIcon size={17} />
      </button>

      {mobileOpen ? (
        <div className="experiment-project-sidebar__overlay">
          <button
            tabIndex={0}
            type="button"
            className="experiment-project-sidebar__backdrop"
            aria-label="Close experiment projects"
            onClick={() => setMobileOpen(false)}
          />
          <div
            ref={drawerRef}
            id={drawerId}
            className="experiment-project-sidebar__drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Experiment projects"
          >
            <header className="experiment-project-sidebar__drawer-header">
              <span className="experiment-project-sidebar__brand-icon" aria-hidden="true">
                <FlaskConicalIcon size={17} strokeWidth={1.7} />
              </span>
              <span className="experiment-project-sidebar__brand-copy">
                <small>Experiment Project</small>
                <strong>Choose a canvas</strong>
              </span>
              <button
                tabIndex={0}
                type="button"
                className="experiment-project-sidebar__drawer-close"
                data-experiment-drawer-close
                aria-label="Close experiment projects"
                onClick={() => setMobileOpen(false)}
              >
                <XIcon size={16} />
              </button>
            </header>
            <ProjectLinks
              activeId={activeId}
              onNavigate={navigate}
              label="Experiment projects mobile"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
