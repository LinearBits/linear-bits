import { useState } from 'react';
import { BookOpen, BriefcaseBusiness, Check, ChevronDown, Layers, Shield } from 'lucide-react';
import { BrandWordmark } from './BrandLogo';
import { EagleMark } from './EagleMark';
import './modeSwitcher.css';

export type ProductMode = 'erp' | 'learn' | 'jobs' | 'admin';

const MODES = [
  {
    id: 'erp',
    name: 'Linear ERP',
    description: 'Manage sales, inventory, and finances',
    icon: Layers,
  },
  {
    id: 'learn',
    name: 'LinearBits Learn',
    description: 'Practice coding and system design',
    icon: BookOpen,
  },
  {
    id: 'jobs',
    name: 'Linear Jobs',
    description: 'Find jobs and track applications',
    icon: BriefcaseBusiness,
  },
  {
    id: 'admin',
    name: 'LinearBits Admin',
    description: 'Manage content & operations',
    icon: Shield,
  },
] as const;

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
  const loadMenu = () => {
    setLoadFailed(false);
    void import('@radix-ui/react-dropdown-menu')
      .then((menu) => {
        setDropdownMenu(menu);
        setOpen(true);
      })
      .catch((error: unknown) => {
        console.error('Unable to load workspace menu', error);
        setLoadFailed(true);
      });
  };
  const trigger = (
    <button
      type="button"
      className="mode-switcher"
      data-compact={compact || undefined}
      title={loadFailed ? 'Unable to load workspace menu — click to retry' : undefined}
      aria-label={`Switch mode, current: ${MODES.find((entry) => entry.id === mode)?.name}${loadFailed ? ' (menu failed to load, click to retry)' : ''}`}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={DropdownMenu ? undefined : loadMenu}
      onKeyDown={
        DropdownMenu
          ? undefined
          : (event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                loadMenu();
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
      <ChevronDown className="mode-switcher__caret" size={14} aria-hidden="true" />
    </button>
  );
  if (!DropdownMenu) return trigger;
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="mode-switcher__menu"
          align="start"
          sideOffset={8}
          collisionPadding={12}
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
              {entry.id === mode && <Check size={16} className="text-accent" aria-hidden="true" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
