import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  SparklesIcon,
  CheckIcon,
  LayoutGridIcon,
  EyeIcon,
  Minimize2Icon,
  MonitorIcon,
  PresentationIcon,
  SaveIcon,
  Trash2Icon,
  BookmarkIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import {
  deleteCustomLayoutPreset,
  useCanvasPrefs,
  type CustomLayoutPreset,
} from '@/store/canvas-layout';
import { chromeText } from '../../../../shell/chromeUi';
import { useTransientValue } from '@/hooks/useTransientValue';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { nodeText } from '@/components/shared/nodeui';
import { LAYOUT_PRESET_META, type LayoutPreset } from '../layout/layout';
import { isImeComposing } from '@/lib/utils/keyboard';

/** How long the "Applied …" confirmation stays up. */
const APPLIED_FEEDBACK_MS = 1800;

const PRESET_ICONS: Record<LayoutPreset, React.ReactNode> = {
  Full: <LayoutGridIcon className="h-4 w-4" />,
  TraceFocus: <EyeIcon className="h-4 w-4" />,
  Minimal: <Minimize2Icon className="h-4 w-4" />,
  Theater: <MonitorIcon className="h-4 w-4" />,
  Demo: <PresentationIcon className="h-4 w-4" />,
};

export function PresetPopover({
  onApply,
  onSaveCustom,
  onApplyCustom,
  triggerClassName,
  dense,
}: {
  onApply: (preset: LayoutPreset) => void;
  /** Snapshot current removed panels + positions under a name. */
  onSaveCustom?: (name: string) => void;
  onApplyCustom?: (preset: CustomLayoutPreset) => void;
  triggerClassName?: string;
  dense?: boolean;
}) {
  const prefs = useCanvasPrefs();
  // Saved layouts are kept in this browser for guests and Free accounts.
  const { canSave, planUnresolved } = usePersonalizationAccess();
  const saveLocked = !canSave && !planUnresolved;
  const customPresets = canSave ? prefs.customPresets : [];
  const [open, setOpen] = useState(false);
  const [applied, showApplied] = useTransientValue<string | null>(null);
  const [, bump] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 288,
    anchorRef: triggerRef,
    gap: 6,
  });

  const apply = (preset: LayoutPreset) => {
    onApply(preset);
    showApplied(preset, APPLIED_FEEDBACK_MS);
    setOpen(false);
  };

  const applyCustom = (preset: CustomLayoutPreset) => {
    onApplyCustom?.(preset);
    showApplied(preset.name, APPLIED_FEEDBACK_MS);
    setOpen(false);
  };

  const [savingCustom, setSavingCustom] = useState(false);
  const [customName, setCustomName] = useState('');

  const saveCurrent = () => {
    if (!onSaveCustom || !canSave) return;
    setSavingCustom(true);
  };

  const handleConfirmSave = () => {
    const name = customName.trim();
    if (!name || !onSaveCustom) return;
    onSaveCustom(name);
    setCustomName('');
    setSavingCustom(false);
    bump((n) => n + 1);
    showApplied(name, APPLIED_FEEDBACK_MS);
  };

  const removeCustom = (id: string) => {
    deleteCustomLayoutPreset(id);
    bump((n) => n + 1);
  };

  return (
    <div className="project-preset relative">
      <Tooltip label="Layout presets">
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Layout presets"
          className={cn(
            dense
              ? 'project-action-btn project-preset__trigger flex w-full items-center gap-1.5 rounded-md border border-edge bg-panel2 px-1.5 py-1 text-left text-ink2 transition-colors hover:border-accent hover:text-accent'
              : 'project-action-btn project-preset__trigger grid h-5 w-5 place-items-center rounded-md border border-edge bg-panel2 text-ink2 transition-colors hover:border-accent hover:text-accent',
            triggerClassName,
          )}
        >
          <SparklesIcon className={dense ? 'h-3 w-3 shrink-0' : 'h-3 w-3'} />
          {dense && <span className="min-w-0 flex-1 truncate">Layout preset</span>}
        </button>
      </Tooltip>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={panelStyle}
            className={cn(
              'project-popover project-preset__panel fixed z-[80] rounded-xl border border-edge bg-panel p-2.5 shadow-theme-xl',
              !pos && 'invisible',
            )}
          >
            <h4 className={cn('mb-0.5 font-semibold text-ink', chromeText.sm)}>Layout presets</h4>
            <p className={cn('mb-2 text-ink3', chromeText.xs)}>
              One-click canvas arrangements for different workflows.
            </p>
            <div className="flex flex-col gap-1.5">
              {(Object.keys(LAYOUT_PRESET_META) as LayoutPreset[]).map((id) => {
                const p = LAYOUT_PRESET_META[id];
                return (
                  <button
                    tabIndex={0}
                    key={id}
                    type="button"
                    onClick={() => apply(id)}
                    className="project-preset__item group flex items-start gap-2 rounded-lg border border-edge/80 p-2 text-left transition-all hover:border-accent hover:bg-panel2/80 hover:shadow-theme-xs active:scale-[0.99]"
                  >
                    <span className="project-preset__icon mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accentbg text-accent ring-1 ring-accent/20 transition-transform group-hover:scale-105">
                      {PRESET_ICONS[id]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block font-medium text-ink group-hover:text-accent transition-colors',
                          chromeText.sm,
                        )}
                      >
                        {p.label}
                      </span>
                      <span className={cn('block text-ink3', chromeText.xs)}>{p.description}</span>
                      <span
                        className={cn('mt-1 block font-mono tracking-tight text-ink3', nodeText.xs)}
                      >
                        {p.sketch}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {(onSaveCustom || customPresets.length > 0) && (
              <div className="mt-2.5 border-t border-edge/70 pt-2">
                <h5 className={cn('mb-1.5 font-medium text-ink2', chromeText.xs)}>Saved layouts</h5>
                {customPresets.length > 0 && (
                  <div className="mb-1.5 flex flex-col gap-1">
                    {customPresets.map((preset) => (
                      <div
                        key={preset.id}
                        className="project-preset__custom flex items-center gap-1 rounded-md border border-edge p-1"
                      >
                        <button
                          tabIndex={!onApplyCustom ? -1 : 0}
                          type="button"
                          onClick={() => applyCustom(preset)}
                          disabled={!onApplyCustom}
                          className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-panel2 disabled:opacity-50"
                        >
                          <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span className={cn('truncate text-ink', chromeText.sm)}>
                            {preset.name}
                          </span>
                        </button>
                        <Tooltip label="Delete saved layout">
                          <button
                            tabIndex={0}
                            type="button"
                            onClick={() => removeCustom(preset.id)}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink3 hover:bg-badbg hover:text-bad"
                            aria-label={`Delete ${preset.name}`}
                          >
                            <Trash2Icon className="h-3 w-3" />
                          </button>
                        </Tooltip>
                      </div>
                    ))}
                  </div>
                )}
                {onSaveCustom &&
                  (savingCustom ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        onKeyDown={(e) => {
                          // Kept from the popover too: its Escape closes it mid-composition.
                          if (isImeComposing(e)) {
                            e.stopPropagation();
                            return;
                          }
                          if (e.key === 'Enter') handleConfirmSave();
                          if (e.key === 'Escape') setSavingCustom(false);
                        }}
                        aria-label="Preset name"
                        placeholder="Preset name…"
                        className={cn(
                          'h-7 min-w-0 flex-1 rounded border border-edge bg-panel2 px-2 text-ink outline-none placeholder:text-ink3 focus:border-accent',
                          chromeText.xs,
                        )}
                      />
                      <button
                        tabIndex={0}
                        type="button"
                        disabled={!customName.trim()}
                        onClick={handleConfirmSave}
                        className={cn(
                          'inline-flex h-7 items-center justify-center rounded bg-accent px-2 font-medium text-[var(--accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-40',
                          chromeText.xs,
                        )}
                      >
                        Save
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => setSavingCustom(false)}
                        className={cn(
                          'inline-flex h-7 items-center justify-center rounded px-1.5 text-ink3 hover:text-ink',
                          chromeText.xs,
                        )}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={saveCurrent}
                      className={cn(
                        'project-preset__save flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-edge px-2 py-1.5 text-ink2 transition-colors hover:border-accent hover:text-accent',
                        chromeText.xs,
                      )}
                    >
                      <ProLockGlyph locked={saveLocked}>
                        <SaveIcon className="h-3.5 w-3.5" />
                      </ProLockGlyph>
                      Save current as…
                    </button>
                  ))}
                {onSaveCustom && customPresets.length > 0 ? (
                  <SaveToAccountHint source="canvas-layout" what="layouts" className="mt-1.5" />
                ) : null}
              </div>
            )}

            {applied && (
              <div
                className={cn(
                  'project-preset__applied mt-2 flex items-center gap-1.5 rounded-md bg-accentbg px-2 py-1.5 text-accent',
                  chromeText.sm,
                )}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                Applied {applied}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
