import { isValidElement, memo, useMemo, type MouseEvent, type ReactNode } from 'react';
import { SparklesIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import { useDojoKeyboardFeedback } from './DojoKeyboardFeedback';

export interface DojoCellActionTabProps {
  /** The action description, e.g. "Flip middle card" or "Walk L right". */
  action: string;
  /** Primary keyboard trigger key, e.g. "m", "l", "h", " ", "Enter". */
  actionKey: string;
  /** Optional custom icon; defaults to Sparkles. Can be a LucideIcon component or ReactNode. */
  icon?: LucideIcon | ReactNode | undefined;
  /** Explicit click callback. If omitted, dispatches a keydown event for `actionKey`. */
  onClick?: (() => void) | undefined;
  /** Whether this action is the recommended next algorithmic move. Defaults to true. */
  recommended?: boolean | undefined;
  /**
   * Layout variant:
   * - `array` (default): 1D array cell, horizontally centered on the cell's top edge.
   * - `matrix`: 2D grid cell, elevated above row dividers with extra contrast.
   */
  variant?: 'array' | 'matrix' | undefined;
  /** Optional extra classes on the tab container. */
  className?: string | undefined;
}

function formatKeyLabel(key: string): string {
  const lower = key.toLowerCase();
  if (lower === ' ' || lower === 'space') return '␣';
  if (lower === 'enter' || lower === 'return') return '↵';
  if (lower === 'arrowleft') return '←';
  if (lower === 'arrowright') return '→';
  if (lower === 'arrowup') return '↑';
  if (lower === 'arrowdown') return '↓';
  if (lower === 'backspace') return '⌫';
  if (lower === 'escape') return 'esc';
  return key.toUpperCase();
}

/**
 * World-class curved action tab docked onto the top edge of an array or 2D matrix cell.
 * Displays an icon + glowing keycap by default, smoothly expanding on hover/focus
 * to reveal the full action description. Clickable and keyboard-driven.
 */
export const DojoCellActionTab = memo(function DojoCellActionTab({
  action,
  actionKey,
  icon,
  onClick,
  recommended = true,
  variant = 'array',
  className,
}: DojoCellActionTabProps) {
  const feedback = useDojoKeyboardFeedback();
  const displayKey = useMemo(() => formatKeyLabel(actionKey), [actionKey]);

  const isPressed = useMemo(() => {
    if (!feedback.pressed || !feedback.currentKey) return false;
    const cur = feedback.currentKey.toLowerCase();
    const target = actionKey.toLowerCase();
    if (cur === target) return true;
    if (target === ' ' && (cur === ' ' || cur === 'space')) return true;
    if ((target === 'enter' || target === 'return') && (cur === 'enter' || cur === 'return'))
      return true;
    return false;
  }, [feedback.pressed, feedback.currentKey, actionKey]);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    // A tab that stays on its cell would otherwise take the next Enter or Space
    // and play its own recommended move instead of the key the learner meant.
    if (e.detail > 0) e.currentTarget.blur();
    playDojoClick();
    if (onClick) {
      onClick();
    } else {
      const dispatchedKey = actionKey.toLowerCase() === 'space' ? ' ' : actionKey;
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: dispatchedKey, bubbles: true, cancelable: true }),
      );
    }
  };

  const renderIcon = () => {
    if (!icon) {
      return <SparklesIcon className="dojo-cell-action-tab__icon shrink-0" aria-hidden />;
    }
    if (isValidElement(icon)) {
      return icon;
    }
    if (typeof icon === 'function') {
      const IconComponent = icon as LucideIcon;
      return <IconComponent className="dojo-cell-action-tab__icon shrink-0" aria-hidden />;
    }
    return (
      <span
        className="dojo-cell-action-tab__icon shrink-0 font-mono text-[0.7rem] leading-none"
        aria-hidden
      >
        {icon as ReactNode}
      </span>
    );
  };

  return (
    <div
      className={cn(
        'dojo-cell-action-tab',
        `dojo-cell-action-tab--${variant}`,
        recommended && 'dojo-cell-action-tab--recommended',
        isPressed && 'dojo-cell-action-tab--pressed',
        className,
      )}
      data-dojo-cell-action={actionKey}
    >
      <button
        tabIndex={0}
        type="button"
        className="dojo-cell-action-tab__trigger"
        onClick={handleClick}
        aria-label={`${action} (${displayKey})`}
        title={`${action} (${displayKey})`}
      >
        <svg
          className="dojo-cell-action-tab__contour dojo-cell-action-tab__contour--left"
          width="8"
          height="8"
          viewBox="0 0 8 8"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <path d="M0 8 C4 8 8 4 8 0 V8 H0 Z" className="dojo-cell-action-tab__contour-fill" />
          <path
            d="M0 8 C4 8 8 4 8 0"
            className="dojo-cell-action-tab__contour-stroke"
            strokeWidth="1"
            fill="none"
          />
        </svg>
        <span className="dojo-cell-action-tab__capsule">
          {renderIcon()}
          <kbd className="dojo-cell-action-tab__kbd">{displayKey}</kbd>
          <span className="dojo-cell-action-tab__label">{action}</span>
        </span>
        <svg
          className="dojo-cell-action-tab__contour dojo-cell-action-tab__contour--right"
          width="8"
          height="8"
          viewBox="0 0 8 8"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <path d="M8 8 C4 8 0 4 0 0 V8 H8 Z" className="dojo-cell-action-tab__contour-fill" />
          <path
            d="M8 8 C4 8 0 4 0 0"
            className="dojo-cell-action-tab__contour-stroke"
            strokeWidth="1"
            fill="none"
          />
        </svg>
      </button>
    </div>
  );
});
