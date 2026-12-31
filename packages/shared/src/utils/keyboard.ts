import { isImeComposing } from '../ui/imeComposing';

export { isImeComposing };

export function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  const role = target.getAttribute('role')?.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    role === 'textbox' ||
    target.isContentEditable ||
    target.closest('[contenteditable="true"], .cm-editor') != null
  );
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (isEditableTarget(target)) return true;
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return (
    target.closest(
      'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="option"], [role="tab"], [role="slider"]',
    ) != null
  );
}

const MODIFIER_ONLY_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift']);

function formatKeyLabel(key: string): string {
  switch (key) {
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'Escape':
      return 'Esc';
    case ' ':
      return 'Space';
    default:
      return key;
  }
}

export function formatKeyEvent(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): string {
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.metaKey) parts.push('⌘');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey && (event.key.length > 1 || event.ctrlKey || event.metaKey || event.altKey)) {
    parts.push('Shift');
  }
  if (!MODIFIER_ONLY_KEYS.has(event.key)) parts.push(formatKeyLabel(event.key));
  return parts.join('+');
}

export function isModifierOnlyKey(key: string): boolean {
  return MODIFIER_ONLY_KEYS.has(key);
}

function primaryModifierLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl';
  const platform = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘' : 'Ctrl';
}

export function shortcutHint(key: string): string {
  const modifier = primaryModifierLabel();
  return modifier === '⌘' ? `⌘${key}` : `${modifier}+${key}`;
}

const PC_KEYS: Readonly<Record<string, string>> = {
  '⌘': 'Ctrl',
  '⇧': 'Shift',
  '⌥': 'Alt',
  '⏎': 'Enter',
  '↵': 'Enter',
};

export function keyCapLabel(key: string): string {
  return primaryModifierLabel() === '⌘' ? key : (PC_KEYS[key] ?? key);
}

export function chordHint(chord: string): string {
  return primaryModifierLabel() === '⌘' ? chord : Array.from(chord, keyCapLabel).join('+');
}

export function altShortcutHint(key: string): string {
  return primaryModifierLabel() === '⌘' ? `⌥${key}` : `Alt+${key}`;
}
