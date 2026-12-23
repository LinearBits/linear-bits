import { useEffect, useRef } from 'react';
import type { PlatformEventName } from '@linearbits/sdk';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionHooks,
  getExtensionModuleAccess,
  getGatedExtensionNavItems,
  getExtensionShortcuts,
  isExtensionEnabled,
  type OwnedHook,
  type OwnedShortcut,
} from '@/lib/extensions/contributions';
import {
  emitPlatformEvent,
  reportExtensionError,
  subscribePlatformEvent,
} from '@/lib/extensions/events';
import { publishExtensionNavItems } from '@/lib/extensions/navStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  createPlatformHost,
  DEFAULT_WORKSPACE_CONTEXT,
  type ExtensionHostServices,
} from './createPlatformHost';
import { useExtensionHostServices } from './ExtensionFrame';

type AnyPlatformHandler = (
  payload: unknown,
  host: ReturnType<typeof createPlatformHost>,
) => unknown;

/** Subscribes every hook handler; returns one function that unsubscribes them all. */
export function startExtensionHooks(
  hooks: readonly OwnedHook[],
  services: () => ExtensionHostServices,
): () => void {
  const stops: (() => void)[] = [];
  for (const { owner, hook } of hooks) {
    for (const [type, handler] of Object.entries(hook.on) as [string, unknown][]) {
      if (typeof handler !== 'function') continue;
      stops.push(
        subscribePlatformEvent(type as PlatformEventName, (payload) => {
          const current = services();
          if (!isExtensionEnabled(owner, hook.featureFlag, current)) return;
          if (!canAccessExtension(getExtensionModuleAccess(owner), current.viewer)) return;
          const host = createPlatformHost(current, owner);
          void Promise.resolve()
            .then(() => (handler as AnyPlatformHandler)(payload, host))
            .catch((error: unknown) => reportExtensionError(owner, error));
        }),
      );
    }
  }
  return () => {
    for (const stop of stops) stop();
  };
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function normalizeEventKey(key: string): string {
  if (key === ' ') return 'space';
  if (key === '/') return 'slash';
  if (key === '.') return 'period';
  if (key === ',') return 'comma';
  if (key === '`') return 'backquote';
  return key.toLowerCase();
}

export function matchesExtensionShortcut(event: KeyboardEvent, chord: string): boolean {
  const parts = chord
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length < 2) return false;
  const trigger = parts[parts.length - 1]!;
  const mods = new Set(parts.slice(0, -1));
  const isApple =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`);
  const wantMeta = mods.has('meta') || (mods.has('mod') && isApple);
  const wantCtrl = mods.has('ctrl') || (mods.has('mod') && !isApple);
  const wantAlt = mods.has('alt');
  const wantShift = mods.has('shift');

  if (event.metaKey !== wantMeta) return false;
  if (event.ctrlKey !== wantCtrl) return false;
  if (event.altKey !== wantAlt) return false;
  if (event.shiftKey !== wantShift) return false;
  if (normalizeEventKey(event.key) === trigger) return true;
  // macOS Option rewrites the character (⌥⇧S reads 'Í'), so an Alt chord
  // falls back to the physical key.
  return wantAlt && physicalKey(event.code) === trigger;
}

const PHYSICAL_KEYS: Readonly<Record<string, string>> = {
  Space: 'space',
  Slash: 'slash',
  Period: 'period',
  Comma: 'comma',
  Backquote: 'backquote',
};

function physicalKey(code: string | undefined): string | null {
  if (!code) return null;
  const match = /^(?:Key([A-Z])|Digit(\d))$/.exec(code);
  if (match) return (match[1] ?? match[2] ?? '').toLowerCase();
  return PHYSICAL_KEYS[code] ?? null;
}

function startExtensionShortcuts(
  shortcuts: readonly OwnedShortcut[],
  services: () => ExtensionHostServices,
): () => void {
  if (!shortcuts.length || typeof window === 'undefined') return () => undefined;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isImeComposing(event) || isEditableElement(event.target)) return;
    const current = services();
    for (const { owner, shortcut } of shortcuts) {
      if (!isExtensionEnabled(owner, shortcut.featureFlag, current)) continue;
      if (!canAccessExtension([getExtensionModuleAccess(owner), shortcut.access], current.viewer)) {
        continue;
      }
      if (!matchesExtensionShortcut(event, shortcut.keys)) continue;
      event.preventDefault();
      const host = createPlatformHost(current, owner);
      void Promise.resolve()
        .then(() => shortcut.run(host))
        .catch((error: unknown) => reportExtensionError(owner, error));
      return;
    }
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}

/**
 * Runs extension hooks, shortcuts, nav publication, and shell-level lifecycle
 * events. Mounted once lazily by the app when at least one extension pack exists.
 */
export function ExtensionHooksHost() {
  const runtime = useAppRuntime();
  const services = useExtensionHostServices();
  const servicesRef = useRef(services);
  servicesRef.current = services;
  const { viewer } = services;
  const context = services.context ?? DEFAULT_WORKSPACE_CONTEXT;

  useEffect(() => {
    publishExtensionNavItems(getGatedExtensionNavItems(), runtime);
  }, [runtime]);

  useEffect(() => startExtensionHooks(getExtensionHooks(), () => servicesRef.current), []);

  useEffect(() => startExtensionShortcuts(getExtensionShortcuts(), () => servicesRef.current), []);

  useEffect(() => {
    if (context.route)
      emitPlatformEvent('route.changed', { route: context.route, path: context.path });
  }, [context.route, context.path]);

  useEffect(() => {
    emitPlatformEvent('viewer.changed', { signedIn: viewer.signedIn });
  }, [viewer.signedIn]);

  useEffect(() => {
    if (context.problemId) {
      emitPlatformEvent('problem.opened', {
        problemId: context.problemId,
        courseId: context.courseId,
      });
    }
  }, [context.problemId, context.courseId]);

  useEffect(() => {
    emitPlatformEvent('language.changed', { language: context.language });
  }, [context.language]);

  useEffect(() => {
    emitPlatformEvent('theme.changed', { theme: context.theme });
  }, [context.theme]);

  return null;
}
