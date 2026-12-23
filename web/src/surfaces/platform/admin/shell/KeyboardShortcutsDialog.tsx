import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { KeyboardIcon } from 'lucide-react';
import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import { adminSubpath, type AdminModule } from './adminRegistry';
import { isTypingTarget, moduleShortcutKey } from './moduleShortcuts';
import { Dialog } from './overlays';

const OPEN_EVENT = 'admin:keyboard-shortcuts';
const OPEN_OVERLAY_SELECTOR = '[aria-modal="true"], [role="dialog"], [role="menu"]';

/** Opens the shortcuts overlay from a button or a palette command. */
export function openAdminKeyboardShortcuts() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Feedback owns `?` on its own route (its triage keys overlay). */
function routeOwnsQuestionMark(pathname: string): boolean {
  const sub = adminSubpath(pathname);
  return sub === 'feedback' || sub.startsWith('feedback/');
}

function Row({ keys, label }: { keys: readonly string[]; label: string }) {
  return (
    <li className="flex min-h-8 items-center justify-between gap-3 text-xs text-ink2">
      <span className="min-w-0 truncate">{label}</span>
      <KeyboardShortcut keys={keys} variant="keycaps" />
    </li>
  );
}

/**
 * Global `?` overlay listing the console's keys. Mounted once by the shell.
 * Ignores `?` typed into a field, and leaves the key to Feedback on its route.
 */
export function KeyboardShortcutsDialog({
  visibleModules,
}: {
  visibleModules: readonly AdminModule[];
}) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const feedbackOwnsKey = routeOwnsQuestionMark(pathname);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '?' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.defaultPrevented || event.isComposing || feedbackOwnsKey) return;
      if (isTypingTarget(event.target)) return;
      // Another overlay holds the keyboard: a modal (palette, confirm) or a
      // non-modal Popover (account menu, filters, row menus) — stacking a focus trap
      // over an open popover strands it behind the scrim.
      if (document.querySelector(OPEN_OVERLAY_SELECTOR)) return;
      event.preventDefault();
      setOpen(true);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [feedbackOwnsKey]);

  const numbered = visibleModules
    .map((module) => ({ module, key: moduleShortcutKey(visibleModules, module) }))
    .filter((entry): entry is { module: AdminModule; key: string } => entry.key !== null);

  return (
    <Dialog
      open={open}
      onClose={close}
      icon={KeyboardIcon}
      title="Keyboard shortcuts"
      description="Available anywhere in the console unless a field has focus."
      width="max-w-lg"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <section aria-labelledby="admin-shortcuts-general">
          <h3
            id="admin-shortcuts-general"
            className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink3"
          >
            General
          </h3>
          <ul>
            <Row keys={['Meta', 'K']} label="Command palette" />
            <Row keys={['?']} label="This list" />
            <Row keys={['Meta', 'S']} label="Save in editors" />
            <Row keys={['Esc']} label="Close dialog, sheet or palette" />
            <Row keys={['Alt', '1–0']} label="Open module 1–10" />
          </ul>
        </section>
        {numbered.length ? (
          <section aria-labelledby="admin-shortcuts-modules">
            <h3
              id="admin-shortcuts-modules"
              className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink3"
            >
              Modules
            </h3>
            <ul>
              {numbered.map(({ module, key }) => (
                <Row key={module.id} keys={['Alt', key]} label={module.title} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}
