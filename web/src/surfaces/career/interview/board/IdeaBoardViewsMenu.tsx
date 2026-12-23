import { useRef, useState } from 'react';
import { LayoutTemplateIcon, ListOrderedIcon, PanelBottomIcon } from 'lucide-react';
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
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className="idea-board__pill-btn"
        aria-label="Board views and templates"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <LayoutTemplateIcon size={14} /> Board <BoardCaret open={open} />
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
            icon={<LayoutTemplateIcon size={14} />}
            label="Template gallery"
            disabled={!canEdit}
            onSelect={pick(onTemplates)}
          />
          <MenuItem
            icon={<PanelBottomIcon size={14} />}
            label="Board outline"
            checked={outlineOpen}
            onSelect={pick(onOutline)}
          />
          <MenuItem
            icon={<ListOrderedIcon size={14} />}
            label="Edit slides"
            checked={slidesOpen}
            onSelect={pick(onSlides)}
          />
        </div>
      ) : null}
    </span>
  );
}
