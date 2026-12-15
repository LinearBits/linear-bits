import { useRef, useState } from 'react';
import { LayoutTemplate, ListOrdered, PanelBottom } from 'lucide-react';
import { BoardCaret } from './BoardCaret';
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';

export function IdeaBoardViewsMenu({
  canEdit,
  outlineOpen,
  slidesOpen,
  onTemplates,
  onOutline,
  onSlides,
}: {
  canEdit: boolean;
  outlineOpen: boolean;
  slidesOpen: boolean;
  onTemplates: () => void;
  onOutline: () => void;
  onSlides: () => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useChromeMenu(open, () => setOpen(false), menuRef, buttonRef);
  const pick = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <span className="idea-board__views-anchor" data-keep="">
      <button
        ref={buttonRef}
        type="button"
        className="idea-board__pill-btn"
        aria-label="Board views and templates"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <LayoutTemplate size={14} /> Board <BoardCaret open={open} />
      </button>
      {open ? (
        <div
          ref={menuRef}
          className="idea-menu idea-board__views-menu"
          role="menu"
          aria-label="Board views and templates"
          onKeyDown={menuKeyDown}
        >
          <MenuItem
            icon={<LayoutTemplate size={14} />}
            label="Template gallery"
            disabled={!canEdit}
            onSelect={pick(onTemplates)}
          />
          <MenuItem
            icon={<PanelBottom size={14} />}
            label="Board outline"
            checked={outlineOpen}
            onSelect={pick(onOutline)}
          />
          <MenuItem
            icon={<ListOrdered size={14} />}
            label="Edit slides"
            checked={slidesOpen}
            onSelect={pick(onSlides)}
          />
        </div>
      ) : null}
    </span>
  );
}
