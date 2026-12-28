import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutTemplateIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '../../../../shell/chromeUi';
import { WORKFLOW_PRESET_ACTIONS, type WorkflowPresetAction } from './workflowPresets';

export function WorkflowPresetPopover({
  onApply,
  dense,
}: {
  onApply: (preset: WorkflowPresetAction) => void;
  dense?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 256,
    anchorRef: triggerRef,
    gap: 4,
  });
  useFocusTrap(open && pos !== null, panelRef, { onEscape: close, restoreFocusRef: triggerRef });

  const apply = (preset: WorkflowPresetAction) => {
    onApply(preset);
    setApplied(preset.id);
    setOpen(false);
  };

  return (
    <div className="workflow-preset relative">
      <Tooltip label="Workflow presets">
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Workflow presets"
          className="project-action-btn workflow-preset__trigger flex items-center gap-1 rounded-md border border-edge px-2 py-1 text-ink2 hover:bg-panel2"
        >
          <LayoutTemplateIcon className="h-3.5 w-3.5" />
          {!dense && <span className={chromeText.sm}>Workflows</span>}
        </button>
      </Tooltip>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={panelStyle}
            className={cn(
              'project-popover workflow-preset__panel fixed z-[80] rounded-lg border border-edge bg-panel p-2 shadow-theme-lg',
              !pos && 'invisible',
            )}
          >
            <h4 className={cn('mb-1 font-semibold text-ink', chromeText.sm)}>Workflow presets</h4>
            {WORKFLOW_PRESET_ACTIONS.map((p) => (
              <button
                tabIndex={0}
                key={p.id}
                type="button"
                onClick={() => apply(p)}
                className={cn(
                  'workflow-preset__item mb-1 w-full rounded border border-edge px-2 py-1.5 text-left hover:bg-panel2',
                  applied === p.id && 'workflow-preset__item--active border-accent',
                )}
              >
                <div className={chromeText.sm}>{p.label}</div>
                <div className={cn('text-ink3', chromeText.xs)}>{p.description}</div>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
