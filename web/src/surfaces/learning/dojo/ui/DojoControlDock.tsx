import { playDojoClick } from '@/store/dojo/dojoAudio';

export type DojoStep = [string, string];

export type PressableShortcut = {
  /** Glyph shown on the key cap. */
  label: string;
  /** `KeyboardEvent.key` the game already handles. */
  key: string;
};

const KEY_EVENT: Record<string, string> = {
  '↵': 'Enter',
  enter: 'Enter',
  Enter: 'Enter',
  esc: 'Escape',
  Esc: 'Escape',
  escape: 'Escape',
  Escape: 'Escape',
  '⌫': 'Backspace',
  backspace: 'Backspace',
  Backspace: 'Backspace',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  space: ' ',
  Space: ' ',
  // Sweep-line writes the close key as a minus sign, not a hyphen.
  '−': '-',
};

/** Hyphen, en dash, or minus sign — the dashes legends use as a range. */
const RANGE_DASH = '[-–−]';
const DIGIT_SPAN = new RegExp(`^(\\d+)\\s*${RANGE_DASH}\\s*(\\d+)$`);
const LETTER_SPAN = new RegExp(`^([a-z])\\s*${RANGE_DASH}\\s*([a-z])$`, 'i');

function digitSpan(token: string): { start: number; end: number } | null {
  const match = token.match(DIGIT_SPAN);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (end < start || end - start > 26) return null;
  return { start, end };
}

function letterSpan(token: string): { start: number; end: number } | null {
  const match = token.match(LETTER_SPAN);
  if (!match) return null;
  const start = match[1]!.toLowerCase().charCodeAt(0);
  const end = match[2]!.toLowerCase().charCodeAt(0);
  if (end < start || end - start > 25) return null;
  return { start, end };
}

function isKeyToken(part: string): boolean {
  if (KEY_EVENT[part]) return true;
  if (digitSpan(part) || letterSpan(part)) return true;
  return part.length > 0 && part.length <= 3 && !/\s/.test(part);
}

function expandToken(token: string): PressableShortcut[] {
  const digits = digitSpan(token);
  if (digits) {
    return Array.from({ length: digits.end - digits.start + 1 }, (_, index) => {
      const digit = String(digits.start + index);
      return { label: digit, key: digit };
    });
  }
  const letters = letterSpan(token);
  if (letters) {
    return Array.from({ length: letters.end - letters.start + 1 }, (_, index) => {
      const letter = String.fromCharCode(letters.start + index);
      return { label: letter, key: letter };
    });
  }
  return [{ label: token, key: KEY_EVENT[token] ?? token }];
}

/**
 * Turn a dock legend (`&`, `↵`, `esc`, `^ / x`, `0–9`, `= or e`) into the
 * keys a click should send. Aliases and ranges become one button each so a
 * mouse can pick the same input the keyboard already sends.
 */
export function pressableShortcuts(label: string): PressableShortcut[] {
  const trimmed = label.trim();
  const parts = trimmed
    .split(/\s+or\s+|\s*\/\s*|\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length > 1 && parts.every(isKeyToken)) return parts.flatMap(expandToken);
  return expandToken(trimmed);
}

/** Send a dock click through the same window keydown path the game listens on. */
function pressDojoShortcut(key: string): void {
  if (!key) return;
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/**
 * Play a clicked keycap. With `onKey` the cap goes straight to the game: a
 * keydown dispatched on `window` has `window` as its target, so every page
 * shortcut that stands down for keys typed inside a modal (presentation `f`,
 * focus-canvas `c`, help `?`, canvas hand tool and node nudges) read the cap
 * as a key pressed on the page behind the dojo dialog.
 */
export function activateShortcut(
  key: string,
  button: HTMLButtonElement,
  onKey?: (key: string) => void,
): void {
  playDojoClick();
  if (onKey) {
    if (key) onKey(key);
  } else {
    pressDojoShortcut(key);
  }
  // A focused dock button would swallow the next Enter or Space.
  button.blur();
}

/** Dock label: first clause only. Intro cards keep the full line. */
export function compactShortcutHelp(help: string): string {
  let text = help.split(/\s+[—–-]\s+/)[0]?.trim() ?? help.trim();
  if (/^restart(\s+the\s+level)?$/i.test(text)) return 'restart';
  return text.replace(/\s+the level$/i, '').trim();
}
