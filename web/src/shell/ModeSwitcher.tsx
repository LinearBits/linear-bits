import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  BookOpenIcon,
  BriefcaseBusinessIcon,
  CheckIcon,
  ChevronDownIcon,
  LayersIcon,
  ShieldIcon,
} from 'lucide-react';
import { BrandWordmark } from './BrandLogo';
import { EagleMark } from './EagleMark';
import './modeSwitcher.css';

export type ProductMode = 'erp' | 'learn' | 'jobs' | 'admin';

const MODES = [
  {
    id: 'erp',
    name: 'Linear ERP',
    description: 'Manage sales, inventory, and finances',
    icon: LayersIcon,
  },
  {
    id: 'learn',
    name: 'LinearBits Learn',
    description: 'Practice coding and system design',
    icon: BookOpenIcon,
  },
  {
    id: 'jobs',
    name: 'Linear Jobs',
    description: 'Find jobs and track applications',
    icon: BriefcaseBusinessIcon,
  },
  {
    id: 'admin',
    name: 'LinearBits Admin',
    description: 'Manage content & operations',
    icon: ShieldIcon,
  },
] as const;

const HOVER_OPEN_DELAY_MS = 80;
const HOVER_CLOSE_DELAY_MS = 150;

export function ModeSwitcher({
  mode,
  showErp = false,
  showJobs = false,
  showAdmin = false,
  compact = false,
  onSelect,
}: {
  mode: ProductMode;
  showErp?: boolean;
  showJobs?: boolean;
  showAdmin?: boolean;
  compact?: boolean;
  onSelect: (mode: ProductMode) => void;
}) {
  const [DropdownMenu, setDropdownMenu] = useState<
    typeof import('@radix-ui/react-dropdown-menu') | null
  >(null);
  const [open, setOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const loadMenu = useCallback((fromHover = false) => {
    setLoadFailed(false);
    void import('@radix-ui/react-dropdown-menu')
      .then((menu) => {
        openedByHoverRef.current = fromHover;
        setDropdownMenu(menu);
        setOpen(true);
      })
      .catch((error: unknown) => {
        console.error('Unable to load workspace menu', error);
        setLoadFailed(true);
      });
  }, []);

  const onHoverEnter = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch') return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (open || openTimerRef.current !== null) return;
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        if (!DropdownMenu) {
          loadMenu(true);
          return;
        }
        openedByHoverRef.current = true;
        setOpen(true);
      }, HOVER_OPEN_DELAY_MS);
    },
    [DropdownMenu, loadMenu, open],
  );

  const onHoverLeave = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!openedByHoverRef.current) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      openedByHoverRef.current = false;
      setOpen(false);
    }, HOVER_CLOSE_DELAY_MS);
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      clearTimers();
      if (!next) {
        openedByHoverRef.current = false;
        setOpen(false);
        return;
      }
      openedByHoverRef.current = false;
      setOpen(true);
    },
    [clearTimers],
  );

  const trigger = (
    <button
      tabIndex={0}
      type="button"
      className="mode-switcher"
      data-compact={compact || undefined}
      title={loadFailed ? 'Unable to load workspace menu — click to retry' : undefined}
      aria-label={`Switch mode, current: ${MODES.find((entry) => entry.id === mode)?.name}${loadFailed ? ' (menu failed to load, click to retry)' : ''}`}
      aria-haspopup="menu"
      aria-expanded={open}
      onPointerEnter={onHoverEnter}
      onPointerLeave={onHoverLeave}
      onClick={
        DropdownMenu
          ? (event) => {
              clearTimers();
              if (open && openedByHoverRef.current) {
                event.preventDefault();
                openedByHoverRef.current = false;
              }
            }
          : () => loadMenu(false)
      }
      onKeyDown={
        DropdownMenu
          ? undefined
          : (event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                loadMenu(false);
              }
            }
      }
    >
      <EagleMark className="mode-switcher__mark" />
      {!compact && (
        <span className="mode-switcher__name">
          <BrandWordmark className="shrink-0" suffix={mode === 'jobs' ? 'Job' : 'Bits'} />
          {mode === 'admin' && <span className="mode-switcher__admin">Admin</span>}
        </span>
      )}
      <ChevronDownIcon className="mode-switcher__caret" size={14} aria-hidden="true" />
    </button>
  );
  if (!DropdownMenu) return trigger;
  return (
    <DropdownMenu.Root open={open} onOpenChange={handleOpenChange} modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="mode-switcher__menu"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onPointerEnter={onHoverEnter}
          onPointerLeave={onHoverLeave}
        >
          <DropdownMenu.Label className="mode-switcher__label">Switch workspace</DropdownMenu.Label>
          {MODES.filter(
            (entry) =>
              entry.id === 'learn' ||
              entry.id === mode ||
              (entry.id === 'erp' ? showErp : entry.id === 'jobs' ? showJobs : showAdmin),
          ).map((entry) => (
            <DropdownMenu.Item
              key={entry.id}
              className="mode-switcher__item"
              aria-current={entry.id === mode ? 'page' : undefined}
              onSelect={() => onSelect(entry.id)}
            >
              <span className="mode-switcher__icon">
                <entry.icon size={18} aria-hidden="true" />
              </span>
              <span className="mode-switcher__copy">
                <strong>{entry.name}</strong>
                <span>{entry.description}</span>
              </span>
              {entry.id === mode && (
                <CheckIcon size={16} className="text-accent" aria-hidden="true" />
              )}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
