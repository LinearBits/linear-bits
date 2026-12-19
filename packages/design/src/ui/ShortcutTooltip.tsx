/**
 * Keyboard-shortcut affordances:
 * - `formatShortcutKeys` / `describeShortcut` / `toAriaKeyShortcuts`: platform-aware
 *   key labels (⌘ vs Ctrl), spoken names, and `aria-keyshortcuts` values.
 * - `ShortcutBadge`: renders a chord (or a "then" sequence) with `KeyboardShortcut`.
 * - `ShortcutTooltip`: wraps any trigger in the design `Tooltip`, showing label + keys.
 * - `ButtonTooltip`: a `Btn` (usually icon-only) with a tooltip, an accessible name
 *   and `aria-keyshortcuts`.
 *
 * Adapted from Supabase apps/studio/components/ui/ShortcutTooltip.tsx, Shortcut.tsx,
 * ShortcutBadge.tsx and ButtonTooltip.tsx (Apache-2.0).
 */
import {
  cloneElement,
  forwardRef,
  Fragment,
  isValidElement,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Tooltip, type TooltipSide } from '../components/Tooltip';
import { KeyboardShortcut } from './ChromePolish';
import { cn } from './cn';
import { Btn } from './formControls';

export type ShortcutPlatform = 'mac' | 'other';
/** One chord (`['mod', 'k']`) or a sequence of chords (`[['g'], ['t']]`). */
export type ShortcutKeys = readonly string[] | readonly (readonly string[])[];

/** Platform from `navigator`; `'other'` when there is no navigator (SSR). */
export function detectShortcutPlatform(): ShortcutPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const hint = nav.userAgentData?.platform ?? nav.platform ?? '';
  if (/mac|iphone|ipad|ipod/i.test(hint)) return 'mac';
  return /Mac OS X|Macintosh|iPhone|iPad/.test(nav.userAgent ?? '') ? 'mac' : 'other';
}

interface KeySpec {
  readonly mac: string;
  readonly other: string;
  readonly spokenMac: string;
  readonly spokenOther: string;
  readonly aria: string;
  readonly platformDependent?: true;
}

function spec(mac: string, other: string, spoken: string, aria: string): KeySpec {
  return { mac, other, spokenMac: spoken, spokenOther: spoken, aria };
}

/** A key whose label (and possibly spoken name) differs between mac and other platforms. */
function platformSpec(
  [mac, other]: readonly [string, string],
  [spokenMac, spokenOther]: readonly [string, string],
  aria: string,
): KeySpec {
  return { mac, other, spokenMac, spokenOther, aria, platformDependent: true };
}

/** `aria` is resolved per platform in `toAriaKeyShortcuts`. */
const MOD = platformSpec(['⌘', 'Ctrl'], ['Command', 'Control'], '');

const KEYS: Readonly<Record<string, KeySpec>> = {
  mod: MOD,
  meta: platformSpec(['⌘', 'Win'], ['Command', 'Windows'], 'Meta'),
  ctrl: platformSpec(['⌃', 'Ctrl'], ['Control', 'Control'], 'Control'),
  alt: platformSpec(['⌥', 'Alt'], ['Option', 'Alt'], 'Alt'),
  shift: platformSpec(['⇧', 'Shift'], ['Shift', 'Shift'], 'Shift'),
  enter: spec('↵', '↵', 'Enter', 'Enter'),
  escape: spec('Esc', 'Esc', 'Escape', 'Escape'),
  tab: spec('Tab', 'Tab', 'Tab', 'Tab'),
  space: spec('Space', 'Space', 'Space', 'Space'),
  backspace: platformSpec(['⌫', 'Backspace'], ['Delete', 'Backspace'], 'Backspace'),
  delete: spec('Del', 'Del', 'Delete', 'Delete'),
  arrowup: spec('↑', '↑', 'Up arrow', 'ArrowUp'),
  arrowdown: spec('↓', '↓', 'Down arrow', 'ArrowDown'),
  arrowleft: spec('←', '←', 'Left arrow', 'ArrowLeft'),
  arrowright: spec('→', '→', 'Right arrow', 'ArrowRight'),
};

const ALIASES: Readonly<Record<string, string>> = {
  cmd: 'meta',
  command: 'meta',
  control: 'ctrl',
  option: 'alt',
  opt: 'alt',
  return: 'enter',
  esc: 'escape',
  del: 'delete',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
};

function lookup(key: string): KeySpec | undefined {
  const k = key.toLowerCase();
  return KEYS[ALIASES[k] ?? k];
}

function plain(key: string): string {
  return key.length === 1 ? key.toUpperCase() : key;
}

function isSequence(keys: ShortcutKeys): keys is readonly (readonly string[])[] {
  return keys.length > 0 && Array.isArray(keys[0]);
}

function toSteps(keys: ShortcutKeys): readonly (readonly string[])[] {
  return isSequence(keys) ? keys : [keys as readonly string[]];
}

/** Display labels for one chord: `['mod','shift','k']` → `['⌘','⇧','K']` on mac, `['Ctrl','Shift','K']` elsewhere. */
export function formatShortcutKeys(
  keys: readonly string[],
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string[] {
  return keys.map((key) => {
    const s = lookup(key);
    return s ? s[platform] : plain(key);
  });
}

/** Spoken form for screen-reader text: "Command Shift K" / "Control Shift K"; steps joined by "then". */
export function describeShortcut(
  keys: ShortcutKeys,
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string {
  return toSteps(keys)
    .map((step) =>
      step
        .map((key) => {
          const s = lookup(key);
          return s ? (platform === 'mac' ? s.spokenMac : s.spokenOther) : plain(key);
        })
        .join(' '),
    )
    .join(' then ');
}

/** `aria-keyshortcuts` value for a single chord (`Meta+K` / `Control+K`); undefined for sequences. */
export function toAriaKeyShortcuts(
  keys: ShortcutKeys,
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string | undefined {
  if (isSequence(keys))
    return keys.length === 1 && keys[0] ? toAriaKeyShortcuts(keys[0], platform) : undefined;
  if (keys.length === 0) return undefined;
  return (keys as readonly string[])
    .map((key) => {
      const s = lookup(key);
      if (s === MOD) return platform === 'mac' ? 'Meta' : 'Control';
      return s ? s.aria : plain(key);
    })
    .join('+');
}

const subscribeNoop = () => () => undefined;

/** SSR-safe platform: `null` during server render and hydration, then the detected platform. */
export function useShortcutPlatform(): ShortcutPlatform | null {
  return useSyncExternalStore(subscribeNoop, detectShortcutPlatform, () => null);
}

export interface ShortcutBadgeProps {
  readonly keys: ShortcutKeys;
  readonly variant?: 'pill' | 'keycaps' | 'inline' | undefined;
  /** Force a platform (tests, docs); detected from `navigator` otherwise. */
  readonly platform?: ShortcutPlatform | undefined;
  readonly className?: string | undefined;
}

/** Visual keybind with a screen-reader spelling; multi-step sequences read "G then T". */
export function ShortcutBadge({ keys, variant = 'pill', platform, className }: ShortcutBadgeProps) {
  const detected = useShortcutPlatform();
  const resolved = platform ?? detected;
  const steps = toSteps(keys);
  const pending =
    resolved === null && steps.some((step) => step.some((k) => lookup(k)?.platformDependent));
  const effective = resolved ?? 'other';
  return (
    <span
      data-slot="shortcut-badge"
      className={cn('inline-flex items-center gap-1', pending && 'invisible', className)}
    >
      <span aria-hidden="true" className="inline-flex items-center gap-1">
        {steps.map((step, i) => (
          <Fragment key={i}>
            {i > 0 ? <span className="text-[11px] text-ink3">then</span> : null}
            <KeyboardShortcut
              keys={formatShortcutKeys(step, effective)}
              variant={variant}
              preformatted
            />
          </Fragment>
        ))}
      </span>
      <span className="sr-only">{describeShortcut(keys, effective)}</span>
    </span>
  );
}

export interface ShortcutTooltipProps {
  readonly label: ReactNode;
  readonly keys?: ShortcutKeys | undefined;
  readonly children: ReactNode;
  readonly side?: TooltipSide | undefined;
  readonly portal?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly platform?: ShortcutPlatform | undefined;
  readonly className?: string | undefined;
}

function tooltipBody(
  label: ReactNode,
  keys: ShortcutKeys | undefined,
  platform: ShortcutPlatform | undefined,
): ReactNode {
  return (
    <span className="inline-flex items-center gap-2">
      <span>{label}</span>
      {keys && keys.length > 0 ? <ShortcutBadge keys={keys} platform={platform} /> : null}
    </span>
  );
}

function tooltipOptions(
  side: TooltipSide | undefined,
  portal: boolean | undefined,
  disabled: boolean | undefined,
  className: string | undefined,
) {
  return {
    ...(side ? { side } : {}),
    ...(portal !== undefined ? { portal } : {}),
    ...(disabled !== undefined ? { disabled } : {}),
    ...(className ? { className } : {}),
  };
}

/**
 * Shows "label  ⌘K" on hover / keyboard focus. The bubble is visual only, so the
 * trigger keeps its own accessible name; a single-element child also gets
 * `aria-keyshortcuts` unless it sets one.
 */
export function ShortcutTooltip({
  label,
  keys,
  children,
  side,
  portal,
  disabled,
  platform,
  className,
}: ShortcutTooltipProps) {
  const detected = useShortcutPlatform();
  const aria = keys ? toAriaKeyShortcuts(keys, platform ?? detected ?? 'other') : undefined;
  let trigger = children;
  if (aria && isValidElement<Record<string, unknown>>(children) && children.type !== Fragment) {
    if (children.props['aria-keyshortcuts'] === undefined) {
      trigger = cloneElement(children as ReactElement<Record<string, unknown>>, {
        'aria-keyshortcuts': aria,
      });
    }
  }
  return (
    <Tooltip
      label={tooltipBody(label, keys, platform)}
      {...tooltipOptions(side, portal, disabled, className)}
    >
      {trigger}
    </Tooltip>
  );
}

export type ButtonTooltipProps = ComponentPropsWithoutRef<typeof Btn> & {
  /** Tooltip text; also the accessible name of an icon-only button without `aria-label`. */
  readonly tooltip: ReactNode;
  readonly shortcut?: ShortcutKeys | undefined;
  readonly tooltipSide?: TooltipSide | undefined;
  /**
   * Keep a disabled button focusable (`aria-disabled`) so keyboard users can still
   * reach its tooltip. Defaults to true.
   */
  readonly focusableWhenDisabled?: boolean | undefined;
  readonly platform?: ShortcutPlatform | undefined;
};

/** A `Btn` with a shortcut-aware tooltip — the standard icon-only toolbar button. */
export const ButtonTooltip = forwardRef<HTMLButtonElement, ButtonTooltipProps>(
  function ButtonTooltip(
    {
      tooltip,
      shortcut,
      tooltipSide,
      focusableWhenDisabled = true,
      platform,
      disabled,
      onClick,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const detected = useShortcutPlatform();
    const aria = shortcut
      ? toAriaKeyShortcuts(shortcut, platform ?? detected ?? 'other')
      : undefined;
    const hasText = children !== undefined && children !== null && children !== false;
    const fallbackName = !hasText && typeof tooltip === 'string' ? tooltip : undefined;
    const softDisabled = Boolean(disabled) && focusableWhenDisabled;
    return (
      <Tooltip
        label={tooltipBody(tooltip, shortcut, platform)}
        {...tooltipOptions(tooltipSide, undefined, undefined, undefined)}
      >
        <Btn
          {...rest}
          ref={ref}
          aria-label={rest['aria-label'] ?? fallbackName}
          aria-keyshortcuts={rest['aria-keyshortcuts'] ?? aria}
          disabled={softDisabled ? undefined : disabled}
          aria-disabled={softDisabled ? true : rest['aria-disabled']}
          className={cn(softDisabled && 'cursor-not-allowed opacity-40', className)}
          onClick={(event) => {
            if (softDisabled) {
              event.preventDefault();
              return;
            }
            onClick?.(event);
          }}
        >
          {children}
        </Btn>
      </Tooltip>
    );
  },
);
