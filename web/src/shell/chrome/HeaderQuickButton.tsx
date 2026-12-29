import type { LucideIcon } from 'lucide-react';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { isPlainLeftClick } from '@/lib/navigation/plainLeftClick';
import './headerQuickActions.css';

export interface HeaderQuickAction {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Accessible name and tooltip; defaults to the label. */
  description?: string;
  /** What the action opens, after the label while there is room for it. */
  detail?: string;
  count?: number;
  /** A real link: middle-click and "copy link" work, a plain click stays in the app. */
  href?: string;
  onSelect: () => void;
  onWarm?: (() => void) | undefined;
  /** `primary` keeps its label longest as the header narrows. */
  rank?: 'primary' | 'secondary';
}

export function HeaderQuickButton({ action }: { action: HeaderQuickAction }) {
  const { icon: Icon, label, detail, count, href, onSelect, onWarm, rank = 'secondary' } = action;
  const name = action.description ?? (detail ? `${label} ${detail}` : label);
  const content = (
    <>
      <Icon className="app-header-quick__icon" aria-hidden="true" />
      <span className="app-header-quick__label">{label}</span>
      {detail ? <span className="app-header-quick__detail">{detail}</span> : null}
      {count ? <span className="app-header-quick__count">{count}</span> : null}
    </>
  );
  const shared = {
    className: 'app-header-quick__btn',
    'data-action': action.id,
    'data-rank': rank,
    'aria-label': name,
    title: name,
    onPointerEnter: onWarm,
    onFocus: onWarm,
  };
  if (!href) {
    return (
      <button type="button" tabIndex={0} onClick={onSelect} {...shared}>
        {content}
      </button>
    );
  }
  return (
    <a
      href={`${getAppBasePath()}${href}`}
      onClick={(event) => {
        if (!isPlainLeftClick(event)) return;
        event.preventDefault();
        onSelect();
      }}
      {...shared}
    >
      {content}
    </a>
  );
}
