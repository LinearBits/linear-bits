/**
 * Password strength feedback: `scorePasswordStrength` is a small, dependency-free
 * heuristic (length, character classes, repeated / sequential runs, a short
 * common-password list); `PasswordStrengthBar` renders it as a four-segment
 * meter with a tone, a label, and a polite live description.
 *
 * The heuristic is guidance, not a security control — enforce real rules
 * server-side.
 *
 * Adapted from Supabase apps/studio/components/ui/PasswordStrengthBar.tsx (Apache-2.0).
 */
import { useMemo, type ReactNode } from 'react';
import { cn } from './cn';
import { TONE_TEXT, type UiTone } from './tone';

export type PasswordStrengthScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordStrengthResult {
  readonly score: PasswordStrengthScore;
  readonly label: string;
  readonly suggestions: string[];
}

export const PASSWORD_STRENGTH_LABELS: Readonly<Record<PasswordStrengthScore, string>> = {
  0: 'Very weak',
  1: 'Weak',
  2: 'Fair',
  3: 'Strong',
  4: 'Very strong',
};

const COMMON_PASSWORDS = new Set([
  'password',
  'passw0rd',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  '111111',
  '000000',
  '123123',
  'qwerty',
  'qwertyuiop',
  'asdfgh',
  'qazwsx',
  'abc123',
  'letmein',
  'welcome',
  'admin',
  'administrator',
  'root',
  'login',
  'iloveyou',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'master',
  'shadow',
  'superman',
  'starwars',
  'trustno1',
  'freedom',
  'whatever',
  'hello',
  'secret',
  'changeme',
  'default',
  'postgres',
  'supabase',
  'linearbits',
]);

const LEET: Readonly<Record<string, string>> = {
  '@': 'a',
  '4': 'a',
  '0': 'o',
  '3': 'e',
  '1': 'i',
  '!': 'i',
  $: 's',
  '5': 's',
  '7': 't',
};

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];

function isCommon(password: string): boolean {
  const lower = password.toLowerCase();
  const stripped = lower.replace(/[\d\W_]+$/u, '');
  const deLeet = Array.from(lower, (ch) => LEET[ch] ?? ch).join('');
  return (
    COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(stripped) || COMMON_PASSWORDS.has(deLeet)
  );
}

/** True when the same character appears three or more times in a row. */
function hasRepeatedRun(password: string): boolean {
  return /(.)\1\1/u.test(password);
}

/** True for three-character ascending/descending code-point runs (abc, 321) or keyboard runs (qwe). */
function hasSequentialRun(password: string): boolean {
  const lower = password.toLowerCase();
  for (let i = 0; i + 2 < lower.length; i += 1) {
    const a = lower.charCodeAt(i);
    const b = lower.charCodeAt(i + 1);
    const c = lower.charCodeAt(i + 2);
    const isAlnum = /[a-z0-9]/u.test(lower[i] ?? '');
    if (isAlnum && ((b - a === 1 && c - b === 1) || (a - b === 1 && b - c === 1))) return true;
    const tri = lower.slice(i, i + 3);
    if (
      KEYBOARD_ROWS.some((row) => row.includes(tri) || [...row].reverse().join('').includes(tri))
    ) {
      return true;
    }
  }
  return false;
}

function clampScore(n: number): PasswordStrengthScore {
  return Math.max(0, Math.min(4, Math.round(n))) as PasswordStrengthScore;
}

/** Heuristic 0–4 strength score with human-readable suggestions (empty at 4). */
export function scorePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, label: PASSWORD_STRENGTH_LABELS[0], suggestions: ['Enter a password.'] };
  }
  const length = Array.from(password).length;
  const lower = /\p{Ll}/u.test(password);
  const upper = /\p{Lu}/u.test(password);
  const digit = /\p{Nd}/u.test(password);
  const symbol = /[^\p{L}\p{Nd}]/u.test(password);
  const classes = [lower, upper, digit, symbol].filter(Boolean).length;
  const repeated = hasRepeatedRun(password);
  const sequential = hasSequentialRun(password);
  const common = isCommon(password);

  const suggestions: string[] = [];
  if (common) suggestions.push('This is a commonly used password.');
  if (length < 12) suggestions.push('Use at least 12 characters.');
  if (!(lower && upper)) suggestions.push('Mix upper- and lowercase letters.');
  if (!digit) suggestions.push('Add a number.');
  if (!symbol) suggestions.push('Add a symbol.');
  if (repeated) suggestions.push('Avoid repeated characters like "aaa".');
  if (sequential) suggestions.push('Avoid sequences like "abc", "123", or "qwe".');

  let score: number;
  if (common) {
    score = 0;
  } else {
    score = length >= 16 ? 3 : length >= 12 ? 2 : length >= 8 ? 1 : 0;
    if (classes >= 3) score += 1;
    if (classes === 4 && length >= 12) score += 1;
    if (repeated) score -= 1;
    if (sequential) score -= 1;
    if (classes === 1) score = Math.min(score, length >= 20 ? 2 : 1);
    if (length < 8) score = Math.min(score, length >= 6 ? 1 : 0);
  }
  const final = clampScore(score);
  return {
    score: final,
    label: PASSWORD_STRENGTH_LABELS[final],
    suggestions: final === 4 ? [] : suggestions,
  };
}

const SCORE_TONE: Readonly<Record<PasswordStrengthScore, UiTone>> = {
  0: 'bad',
  1: 'bad',
  2: 'warn',
  3: 'good',
  4: 'good',
};

const SEGMENT_FILL: Readonly<Record<UiTone, string>> = {
  default: 'bg-accent',
  accent: 'bg-accent',
  good: 'bg-good',
  warn: 'bg-warn',
  bad: 'bg-bad',
  muted: 'bg-surface-300',
};

export interface PasswordStrengthBarProps {
  readonly password: string;
  /** Precomputed result (e.g. from a server-side checker); defaults to `scorePasswordStrength`. */
  readonly result?: PasswordStrengthResult | undefined;
  /** Keep the (empty) bar and live region mounted while the password is empty. */
  readonly showEmpty?: boolean | undefined;
  /** How many suggestions to show under the label. */
  readonly maxSuggestions?: number | undefined;
  /** Id of the live description — point the password input's `aria-describedby` at it. */
  readonly id?: string | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

/** Four-segment password strength meter with a polite live label and suggestions. */
export function PasswordStrengthBar({
  password,
  result,
  showEmpty = false,
  maxSuggestions = 1,
  id,
  label = 'Password strength',
  className,
}: PasswordStrengthBarProps): ReactNode {
  const computed = useMemo(() => result ?? scorePasswordStrength(password), [password, result]);
  const empty = password.length === 0;
  if (empty && !showEmpty) return null;

  const tone = SCORE_TONE[computed.score];
  // A non-empty password always lights at least one segment so typing gets feedback.
  const filled = empty ? 0 : Math.max(1, computed.score);
  const tips = computed.suggestions.slice(0, Math.max(0, maxSuggestions));

  return (
    <div
      data-slot="password-strength"
      data-score={empty ? undefined : computed.score}
      className={cn('flex flex-col gap-1.5', className)}
    >
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={empty ? 0 : computed.score}
        aria-valuetext={empty ? 'No password' : computed.label}
        className="grid grid-cols-4 gap-1"
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            aria-hidden="true"
            data-filled={i < filled ? 'true' : undefined}
            className={cn(
              'h-1 rounded-full motion-safe:transition-colors motion-safe:duration-300',
              i < filled ? SEGMENT_FILL[tone] : 'bg-panel2',
            )}
          />
        ))}
      </div>
      <p id={id} aria-live="polite" className="text-xs leading-snug text-ink3">
        {empty ? null : (
          <>
            <span className="sr-only">{label}: </span>
            <span className={cn('font-medium', TONE_TEXT[tone])}>{computed.label}</span>
            {tips.length > 0 ? <span>{` · ${tips.join(' ')}`}</span> : null}
          </>
        )}
      </p>
    </div>
  );
}
