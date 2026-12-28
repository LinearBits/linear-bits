/**
 * One gear for the arcade's own chrome: sound, language, density, and the
 * shortcuts help. Light and dark follow the app's theme.
 */
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createGamesPortal } from '../ui/gamesPortal';
import { KeyboardIcon, Settings2Icon, XIcon } from 'lucide-react';
import { chromeText, focusRing, useModuleScreen } from '@linearbits/sdk/ui';
import { listFocusables } from '@linearbits/shared/ui/focusable';
import { ToggleSwitch } from '@linearbits/sdk/ui';
import { Segments } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useWorkspace, type ArcadeDensity } from '../../store/workspace';
import { useArcadeStrings, useGamesLocale, type GameLocale } from '../locale';
import { ARCADE_ICON_BUTTON } from './arcadeChrome';

export function SettingsPopover({
  muted,
  onToggleMuted,
  canChangeLocale,
  onShowShortcuts,
}: {
  muted: boolean;
  onToggleMuted: () => void;
  canChangeLocale: boolean;
  onShowShortcuts?: (() => void) | undefined;
}) {
  const t = useArcadeStrings();
  const { density, setDensity } = useWorkspace();
  const { locale, setLocale } = useGamesLocale();
  const hue = useModuleScreen()?.hue ?? 'indigo';
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const localeHintId = useId();
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: locale === 'ar' ? 'left' : 'right',
    panelWidth: 304,
    anchorRef: triggerRef,
    gap: 8,
  });

  useEffect(() => {
    if (!open) return;
    const focusFrame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel) listFocusables(panel)[0]?.focus();
    });
    return () => cancelAnimationFrame(focusFrame);
  }, [open, panelRef]);

  const closeAndRestoreFocus = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const trapPanelFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeAndRestoreFocus();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = panelRef.current
      ? listFocusables(panelRef.current).filter((element) => element.offsetParent !== null)
      : [];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (!panelRef.current?.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="relative">
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        title={t.settings.open}
        aria-label={t.settings.open}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(ARCADE_ICON_BUTTON, open && 'bg-panel2 text-ink')}
      >
        <Settings2Icon aria-hidden="true" className="h-4 w-4" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createGamesPortal(
          <div
            id={panelId}
            ref={panelRef}
            role="dialog"
            aria-label={t.settings.title}
            data-erp-hue={hue}
            onKeyDown={trapPanelFocus}
            style={panelStyle}
            className={cn(
              'fixed z-[80] w-[19rem] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-lg border border-edge bg-panel px-3 pb-3 shadow-lg gn-fadein',
              !pos && 'invisible',
            )}
          >
            <div className="sticky top-0 z-10 mb-1 flex items-center justify-between gap-2 border-b border-edge bg-panel py-2 ps-1">
              <h2 className="text-sm font-semibold text-ink">{t.settings.title}</h2>
              <button
                tabIndex={0}
                type="button"
                aria-label={t.header.close}
                className={ARCADE_ICON_BUTTON}
                onClick={closeAndRestoreFocus}
              >
                <XIcon aria-hidden className="size-4" />
              </button>
            </div>

            <ToggleSwitch
              checked={!muted}
              onChange={onToggleMuted}
              label={t.settings.sound}
              hint={muted ? t.room.soundOff : t.room.soundOn}
              className="min-h-11 items-center px-1 py-1"
            />

            <SettingRow label={t.settings.language}>
              <select
                value={locale}
                disabled={!canChangeLocale}
                title={canChangeLocale ? t.settings.language : t.language.hostOnly}
                aria-label={t.settings.language}
                aria-describedby={canChangeLocale ? undefined : localeHintId}
                onChange={(e) => setLocale(e.target.value as GameLocale)}
                className={cn(
                  focusRing,
                  'min-h-9 min-w-[6rem] cursor-pointer rounded-md border border-edge bg-panel px-2 text-xs font-medium text-ink2 shadow-sm transition hover:bg-panel2 disabled:cursor-not-allowed disabled:opacity-70 pointer-coarse:min-h-11 motion-reduce:transition-none',
                )}
              >
                <option value="ar">{t.language.arabic}</option>
                <option value="en">{t.language.english}</option>
              </select>
            </SettingRow>

            {!canChangeLocale ? (
              <p id={localeHintId} className="mx-1 mb-2 text-xs leading-relaxed text-ink2">
                {t.language.hostOnly}
              </p>
            ) : null}
            <SettingRow label={t.settings.density}>
              <Segments<ArcadeDensity>
                label={t.settings.density}
                value={density}
                options={[
                  { value: 'cozy', label: t.settings.densityCozy },
                  { value: 'compact', label: t.settings.densityCompact },
                ]}
                onChange={setDensity}
              />
            </SettingRow>

            {onShowShortcuts ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  // Park focus on the gear so the help dialog can restore it on close.
                  triggerRef.current?.focus();
                  setOpen(false);
                  onShowShortcuts();
                }}
                className={cn(
                  focusRing,
                  'mt-1 hidden w-full touch-manipulation items-center gap-2 rounded-xl px-2 py-2 text-start text-xs font-bold text-ink2 transition hover:bg-panel2 hover:text-ink motion-reduce:transition-none lg:flex',
                )}
              >
                <KeyboardIcon aria-hidden="true" className="h-4 w-4" /> {t.settings.shortcuts}
              </button>
            ) : null}
          </div>,
          document.body,
        )}
    </div>
  );
}

function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-edge px-1 py-2">
      <span className={cn(chromeText.sm, 'text-ink')}>{label}</span>
      {children}
    </div>
  );
}
