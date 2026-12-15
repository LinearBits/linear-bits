import { useEffect, useRef, type HTMLAttributes } from 'react';
import { Download, FileJson, FileText, ImageDown } from 'lucide-react';
import { menuKeyDown } from './IdeaNodeActionMenu';

/**
 * The action bar's Export button and its menu: Markdown, PNG and the board
 * file. Open state stays with the surface (Escape and pointer-down there close
 * it too); the menu takes focus when it opens and gives it back when it closes.
 */
export function IdeaBoardExportMenu({
  open,
  onOpenChange,
  disabled,
  canExportImage,
  onMarkdown,
  onImage,
  onJson,
  anchorProps,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  /** PNG needs something on the board to draw. */
  canExportImage: boolean;
  onMarkdown: () => void;
  onImage: () => void;
  onJson: () => void;
  /** Hover preview wiring from the surface. */
  anchorProps?: HTMLAttributes<HTMLButtonElement> | undefined;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLSpanElement>(null);

  // The first format takes focus when the menu opens (only then: re-renders
  // while it is open must not pull focus back from wherever Tab went).
  useEffect(() => {
    if (!open) return;
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open, onOpenChange]);

  const close = () => {
    onOpenChange(false);
    buttonRef.current?.focus({ preventScroll: true });
  };
  const pick = (run: () => void) => () => {
    close();
    run();
  };

  return (
    <span ref={rootRef} className="idea-board__export">
      <button
        ref={buttonRef}
        type="button"
        {...anchorProps}
        onClick={() => onOpenChange(!open)}
        disabled={disabled}
        aria-label="Export board"
        aria-haspopup="menu"
        aria-expanded={open}
        className="idea-board__pill-btn"
      >
        <Download size={14} /> Export
      </button>
      {open ? (
        <span
          ref={menuRef}
          className="idea-board__export-menu"
          role="menu"
          aria-label="Export format"
          onKeyDown={(event) => {
            menuKeyDown(event);
            if (event.key === 'Escape') {
              event.stopPropagation();
              close();
            } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
              // A letter typed in the menu is not a board shortcut (N, S, M, R…).
              event.stopPropagation();
            }
          }}
        >
          <button type="button" role="menuitem" onClick={pick(onMarkdown)}>
            <FileText size={14} /> Markdown outline
          </button>
          <button type="button" role="menuitem" disabled={!canExportImage} onClick={pick(onImage)}>
            <ImageDown size={14} /> Image (PNG)
          </button>
          <button type="button" role="menuitem" onClick={pick(onJson)}>
            <FileJson size={14} /> Board file (JSON)
          </button>
        </span>
      ) : null}
    </span>
  );
}
