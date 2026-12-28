import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreVerticalIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { nodeText, nodeIconGlyph } from '@linearbits/design/ui/typography';

export type PanelHeaderActionVariant = 'primary' | 'toggle' | 'ghost' | 'danger';

export function PanelHeaderAction({
  active,
  title,
  label,
  disabled,
  children,
  className,
  variant = 'ghost',
  ariaControls,
  ariaExpanded,
  ariaHaspopup,
  onClick,
}: {
  active?: boolean;
  title: string;
  label?: string;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  variant?: PanelHeaderActionVariant;
  ariaControls?: string;
  ariaExpanded?: boolean;
  ariaHaspopup?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  onClick?: () => void;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick?.();
        }}
        disabled={disabled}
        aria-label={title}
        aria-pressed={active}
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded}
        aria-haspopup={ariaHaspopup}
        data-active={active ? 'true' : undefined}
        data-variant={variant}
        className={cn(
          /* Strudel NodeHeaderAction: ghost size-5 p-0.5 — stays legible in ultra headers.
             Active + danger colours live in theme.css (`.panel-header-action--*`). */
          'panel-header-action nodrag place-items-center rounded-theme p-0.5 transition-all active:scale-95 disabled:pointer-events-none disabled:opacity-30',
          label
            ? cn('flex h-auto min-h-5 w-auto items-center gap-1 px-1.5', nodeText.xs)
            : 'grid size-5 [&>*]:size-[calc(var(--node-icon-glyph)*0.88)]',
          !active && 'text-ink3 hover:bg-muted hover:text-ink',
          `panel-header-action--${variant}`,
          active && 'panel-header-action--active',
          className,
        )}
      >
        {children}
        {label ? (
          <span className="panel-header-action__label max-w-[5.5rem] truncate">{label}</span>
        ) : null}
      </button>
    </Tooltip>
  );
}

export type PanelHeaderMenuItem = {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  confirmPrompt?: string;
};

export function PanelHeaderMenu({
  items,
  title = 'Panel actions',
}: {
  items: PanelHeaderMenuItem[];
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 168,
    anchorRef: triggerWrapRef,
    gap: 4,
  });
  useFocusTrap(open && pos !== null, panelRef, { onEscape: close });

  return (
    <div ref={triggerWrapRef} className="panel-header-menu-anchor relative">
      <PanelHeaderAction
        variant="toggle"
        active={open}
        title={title}
        ariaHaspopup="menu"
        ariaExpanded={open}
        {...(open ? { ariaControls: menuId } : {})}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVerticalIcon className={nodeIconGlyph} />
      </PanelHeaderAction>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={menuId}
            role="menu"
            aria-label={title}
            style={panelStyle}
            className={cn(
              'panel-header-menu fixed z-[80] min-w-[168px] overflow-hidden rounded-[var(--radius)] border border-edge bg-panel py-1 shadow-[var(--shadow-xl)]',
              !pos && 'invisible',
            )}
          >
            {items.map((it, idx) => {
              const showDivider =
                it.dividerBefore || (it.danger && idx > 0 && !items[idx - 1]?.danger);
              return (
                <div key={it.label + '-' + idx}>
                  {showDivider && <div className="my-1 border-t border-edge/60" role="separator" />}
                  <button
                    tabIndex={it.disabled ? -1 : 0}
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    onClick={() => {
                      if (it.disabled) return;
                      if (it.confirmPrompt) {
                        const action = it;
                        setOpen(false);
                        void requestConfirm({
                          title: action.label,
                          body: action.confirmPrompt!,
                          confirmLabel: action.label,
                          tone: action.danger ? 'danger' : 'primary',
                        }).then((ok) => {
                          if (ok) action.onClick();
                        });
                        return;
                      }
                      it.onClick();
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center gap-1.5 px-2 py-1 text-left transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
                      nodeText.sm,
                      it.danger
                        ? 'panel-header-menu__item panel-header-menu__item--danger text-bad hover:bg-badbg/40'
                        : 'panel-header-menu__item text-ink2 hover:bg-panel2 hover:text-ink',
                    )}
                  >
                    {it.icon && (
                      <span className="panel-header-menu__icon grid h-4 w-4 shrink-0 place-items-center text-ink3">
                        {it.icon}
                      </span>
                    )}
                    {it.label}
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
