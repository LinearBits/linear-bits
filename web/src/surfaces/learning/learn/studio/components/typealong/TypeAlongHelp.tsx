/**
 * ta-help — a compact keyboard + modes reference behind a "?" button in the
 * footer. Opens a popover; closes on outside click or Escape.
 */
import { useCallback, useRef, useState } from 'react';
import { HelpCircleIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { shortcutHint } from '@/lib/utils/keyboard';
import { useDismissOnOutside } from '../../hooks/useDismissOnOutside';

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: '(', label: 'auto-fills a function name' },
  { keys: shortcutHint('G'), label: 'start at a line, or drill a span of lines' },
  { keys: 'Esc', label: 'exit Zen focus mode' },
  { keys: 'Enter', label: 'continue once the run is complete' },
];

const MODES: { name: string; label: string }[] = [
  { name: 'Blind', label: 'hide the code and recall from memory' },
  { name: 'Peek', label: 'briefly reveal the code (in Blind)' },
  { name: 'Zen', label: 'focus mode — just you and the code' },
  { name: 'Stepped', label: 'type one section at a time' },
];

export function TypeAlongHelp({
  compact = false,
}: {
  /** Icon-only trigger for the densified header HUD. */
  compact?: boolean;
} = {}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  useDismissOnOutside(open, rootRef, close);

  return (
    <div className="tal-help tal-help--below" ref={rootRef}>
      <Tooltip label="Keyboard & modes">
        <button
          tabIndex={0}
          type="button"
          className={cn('tal-ctl', compact && 'tal-ctl--icon', open && 'tal-ctl--on')}
          aria-expanded={open}
          aria-label="Keyboard and modes help"
          onClick={() => setOpen((o) => !o)}
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          <HelpCircleIcon className="h-3.5 w-3.5" />
          {!compact && <span>Help</span>}
        </button>
      </Tooltip>
      {open && (
        <div
          className="tal-help__pop"
          role="dialog"
          aria-modal="false"
          aria-label="Type-along help"
        >
          <div className="tal-help__title">Keys</div>
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="tal-help__row">
              <kbd>{s.keys}</kbd>
              <span>{s.label}</span>
            </div>
          ))}
          <div className="tal-help__title">Modes</div>
          {MODES.map((m) => (
            <div key={m.name} className="tal-help__row">
              <span className="tal-help__mode">{m.name}</span>
              <span>{m.label}</span>
            </div>
          ))}
          <p className="tal-help__note">Whitespace &amp; special characters are optional.</p>
        </div>
      )}
    </div>
  );
}
