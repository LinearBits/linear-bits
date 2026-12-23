/**
 * The formatting bar of the inline (card) editor: a quiet pill above the
 * words, or — docked in a host toolbar such as a board card's selection bar —
 * a flat button group with a block-style menu. No toolbar plugin, so a sticky
 * stays light. Buttons keep the editor's selection by cancelling their
 * mousedown.
 */
import './globalShim';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { RichUtils } from 'draft-js';
import { createBlockStyleButton, createInlineStyleButton } from '@draft-js-plugins/buttons';
import {
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  Heading1Icon,
  Heading2Icon,
  ItalicIcon,
  LinkIcon as LinkIcon,
  ListIcon,
  ListChecksIcon,
  ListOrderedIcon,
  PilcrowIcon,
  SquareCodeIcon,
  StrikethroughIcon,
  TextQuoteIcon,
  UnderlineIcon,
  type LucideProps,
} from 'lucide-react';
import { LinkInput, selectionHasLink } from './ToolbarButtons';
import { selectionIsChecklist, toggleChecklist } from './checklistCommands';
import {
  BLOCK_STYLES,
  FORMAT_SHORTCUTS,
  blockStyleOf,
  currentBlockType,
  setBlockStyle,
} from './formatCommands';
import type { DraftUIProps } from './types';

const ICON = 13;
const theme = {
  button: 'dfx-pill__btn',
  active: 'dfx-pill__btn--active',
  buttonWrapper: 'dfx-pill__wrap',
};

const BoldButton = createInlineStyleButton({ style: 'BOLD', children: <BoldIcon size={ICON} /> });
const ItalicButton = createInlineStyleButton({
  style: 'ITALIC',
  children: <ItalicIcon size={ICON} />,
});
const UnderlineButton = createInlineStyleButton({
  style: 'UNDERLINE',
  children: <UnderlineIcon size={ICON} />,
});
const StrikeButton = createInlineStyleButton({
  style: 'STRIKETHROUGH',
  children: <StrikethroughIcon size={ICON} />,
});
const BulletsButton = createBlockStyleButton({
  blockType: 'unordered-list-item',
  children: <ListIcon size={ICON} />,
});
const NumbersButton = createBlockStyleButton({
  blockType: 'ordered-list-item',
  children: <ListOrderedIcon size={ICON} />,
});

const TITLES: Record<string, string> = {
  'BOLD text': 'Bold (⌘B)',
  'ITALIC text': 'Italic (⌘I)',
  'UNDERLINE text': 'Underline (⌘U)',
  'STRIKETHROUGH text': `Strikethrough (${FORMAT_SHORTCUTS.strike})`,
  'unordered-list-item': `Bulleted list (${FORMAT_SHORTCUTS.bullets})`,
  'ordered-list-item': `Numbered list (${FORMAT_SHORTCUTS.ordered})`,
};

const BLOCK_ICONS: Record<string, ComponentType<LucideProps>> = {
  unstyled: PilcrowIcon,
  'header-one': Heading1Icon,
  'header-two': Heading2Icon,
  blockquote: TextQuoteIcon,
  'code-block': SquareCodeIcon,
};

const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault();

/** Text / Heading / Subheading / Quote / Code for the blocks under the caret. */
function BlockStyleMenu({ getEditorState, setEditorState }: DraftUIProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = blockStyleOf(currentBlockType(getEditorState()));
  const CurrentIcon = BLOCK_ICONS[current.type] ?? PilcrowIcon;

  // Focus stays in the editor while the menu is open, so a press anywhere
  // else (or Escape) is what closes it.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // Escape closes the menu only: it never reaches the editor, where it
    // would also end the edit.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="dfx-pill__wrap dfx-pill__blocks" onMouseDown={keepSelection}>
      <button
        tabIndex={0}
        type="button"
        className={`dfx-pill__btn dfx-pill__btn--menu${open ? ' dfx-pill__btn--active' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Block style: ${current.label}`}
        title={`Block style: ${current.label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <CurrentIcon size={ICON} aria-hidden />
        <ChevronDownIcon size={9} strokeWidth={2.6} aria-hidden />
      </button>
      {open ? (
        <div className="dfx-pill__menu" role="menu" aria-label="Block style">
          {BLOCK_STYLES.map((style) => {
            const Icon = BLOCK_ICONS[style.type] ?? PilcrowIcon;
            const checked = style.type === current.type;
            return (
              <button
                tabIndex={0}
                key={style.type}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                className="dfx-pill__item"
                onClick={() => {
                  setEditorState(setBlockStyle(getEditorState(), style.type));
                  setOpen(false);
                }}
              >
                <Icon size={14} aria-hidden />
                <span>{style.label}</span>
                {style.shortcut ? <kbd>{style.shortcut}</kbd> : null}
                <CheckIcon size={12} className="dfx-pill__check" aria-hidden />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export interface InlineFormatBarProps extends DraftUIProps {
  /** In a host toolbar instead of above the words: flat buttons plus the block-style menu. */
  docked?: boolean | undefined;
  /** Bumped by ⌘K in the editor: open the link field (or drop the link under the caret). */
  linkRequest?: number | undefined;
  /** Puts focus back in the editor once the link field closes from the keyboard. */
  onRefocus?: (() => void) | undefined;
}

export function InlineFormatBar({
  getEditorState,
  setEditorState,
  docked = false,
  linkRequest = 0,
  onRefocus,
}: InlineFormatBarProps) {
  const [linking, setLinking] = useState(false);
  const state = getEditorState();
  const checklist = selectionIsChecklist(state);
  const hasLink = selectionHasLink(getEditorState);
  // A collapsed caret has nothing to link.
  const canLink = hasLink || !state.getSelection().isCollapsed();
  const styleProps = { theme, getEditorState, setEditorState };
  const button = (label: string) => ({ buttonProps: { title: TITLES[label] ?? label } });

  const link = () => {
    if (hasLink) {
      const current = getEditorState();
      setEditorState(RichUtils.toggleLink(current, current.getSelection(), null));
      return;
    }
    if (canLink) setLinking(true);
  };
  const linkRef = useRef(link);
  linkRef.current = link;
  const seenRequest = useRef(linkRequest);
  useEffect(() => {
    if (linkRequest === seenRequest.current) return;
    seenRequest.current = linkRequest;
    linkRef.current();
  }, [linkRequest]);

  const role = docked ? 'group' : 'toolbar';
  const className = `dfx-pill${docked ? ' dfx-pill--docked' : ''}`;

  if (linking)
    return (
      <div className={className} role={role} aria-label="Add link">
        <LinkInput
          getEditorState={getEditorState}
          setEditorState={setEditorState}
          onDone={(fromKeyboard) => {
            setLinking(false);
            if (fromKeyboard) onRefocus?.();
          }}
        />
      </div>
    );

  return (
    <div className={className} role={role} aria-label="Formatting">
      {docked ? (
        <>
          <BlockStyleMenu getEditorState={getEditorState} setEditorState={setEditorState} />
          <span className="dfx-pill__gap" aria-hidden />
        </>
      ) : null}
      <BoldButton {...styleProps} {...button('BOLD text')} />
      <ItalicButton {...styleProps} {...button('ITALIC text')} />
      <UnderlineButton {...styleProps} {...button('UNDERLINE text')} />
      <StrikeButton {...styleProps} {...button('STRIKETHROUGH text')} />
      <span className="dfx-pill__gap" aria-hidden />
      <BulletsButton {...styleProps} {...button('unordered-list-item')} />
      <NumbersButton {...styleProps} {...button('ordered-list-item')} />
      <div className="dfx-pill__wrap" onMouseDown={keepSelection}>
        <button
          tabIndex={0}
          type="button"
          className={`dfx-pill__btn${checklist ? ' dfx-pill__btn--active' : ''}`}
          aria-label="Checklist"
          aria-pressed={checklist}
          title={`Checklist line (${FORMAT_SHORTCUTS.checklist})`}
          onClick={() => setEditorState(toggleChecklist(getEditorState()))}
        >
          <ListChecksIcon size={ICON} />
        </button>
      </div>
      <span className="dfx-pill__gap" aria-hidden />
      <div className="dfx-pill__wrap" onMouseDown={keepSelection}>
        <button
          tabIndex={0}
          type="button"
          className={`dfx-pill__btn${hasLink ? ' dfx-pill__btn--active' : ''}`}
          aria-label={hasLink ? 'Remove link' : 'Add link'}
          aria-disabled={!canLink || undefined}
          title={
            hasLink
              ? 'Remove link'
              : canLink
                ? `Add link (${FORMAT_SHORTCUTS.link})`
                : `Select text to add a link (${FORMAT_SHORTCUTS.link})`
          }
          onClick={link}
        >
          <LinkIcon size={ICON} />
        </button>
      </div>
    </div>
  );
}
