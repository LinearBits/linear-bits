import { useEffect } from 'react';
import type { AdminModule } from './adminRegistry';
import { useGuardedNavigate } from './navigationGuard';

/**
 * The number row ends at 0 and the handler listens for Digit0–9 only, so ten is
 * the most modules this scheme can ever reach — the tenth is ⌥0. Keys are
 * positional over the modules the viewer can open: a support operator holding
 * three modules gets ⌥1–3, and a module past the tenth is openable by click and
 * ⌘K but has no key, rather than a printed "⌥11" nobody can press.
 */
const MAX_SHORTCUT = 10;

export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** How the module at 1-based `position` is typed, or null when it has no key. */
function shortcutKey(position: number): string | null {
  if (position < 1 || position > MAX_SHORTCUT) return null;
  return position === MAX_SHORTCUT ? '0' : String(position);
}

export function moduleShortcutKey(
  visibleModules: readonly AdminModule[],
  module: AdminModule,
): string | null {
  return shortcutKey(visibleModules.findIndex((item) => item.id === module.id) + 1);
}

function moduleForShortcutEvent(
  event: KeyboardEvent,
  visibleModules: readonly AdminModule[],
): AdminModule | null {
  if (!event.altKey || event.metaKey || event.ctrlKey) return null;
  if (!/^Digit[0-9]$/.test(event.code)) return null;
  const pressed = Number(event.code.replace('Digit', ''));
  const position = pressed === 0 ? MAX_SHORTCUT : pressed;
  return visibleModules[position - 1] ?? null;
}

/**
 * ⌥digit opens a module from anywhere in the console. Mounted once by the
 * shell, inside the navigation guard, so a dirty editor still gets its prompt.
 */
export function AdminModuleShortcuts({
  visibleModules,
}: {
  visibleModules: readonly AdminModule[];
}): null {
  const navigate = useGuardedNavigate();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const module = moduleForShortcutEvent(event, visibleModules);
      if (!module) return;
      event.preventDefault();
      navigate(`/admin/${module.path}`);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, visibleModules]);
  return null;
}
