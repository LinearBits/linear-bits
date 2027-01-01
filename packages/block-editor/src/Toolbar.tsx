import { useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BoldIcon,
  CodeIcon,
  GitCompareIcon,
  ItalicIcon,
  LinkIcon as LinkIcon,
  StrikethroughIcon,
  UnderlineIcon,
  UnlinkIcon,
  XIcon,
} from 'lucide-react';
import { toLinkUrl } from './local';

const formatText = (command: string, value?: string) =>
  document.execCommand(command, false, value ?? undefined);

/**
 * Wrap the selected text in `<code>`. A bare `insertHTML` (no value) inserts
 * the empty string over the selection, so Code deleted what it was asked to format.
 */
const wrapSelectionInCode = () => {
  const text = window.getSelection()?.toString() ?? '';
  if (!text) return;
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  formatText('insertHTML', `<code>${escaped}</code>`);
};

const ToolbarBtn = ({
  onClick,
  icon: Icon,
  tooltip,
}: {
  onClick: () => void;
  icon: LucideIcon;
  tooltip: string;
}) => (
  <button
    tabIndex={0}
    type="button"
    title={tooltip}
    aria-label={tooltip}
    onMouseDown={(event) => {
      event.preventDefault();
      event.stopPropagation();
    }}
    onClick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onClick();
    }}
    className="toolbar-btn rounded-md p-1.5 text-ink2 transition-colors duration-100 hover:bg-panel2 hover:text-ink"
  >
    <Icon className="h-3.5 w-3.5" />
  </button>
);

const ACTIONS = [
  { id: 'bold', icon: BoldIcon, run: () => formatText('bold'), tooltip: 'Bold' },
  { id: 'italic', icon: ItalicIcon, run: () => formatText('italic'), tooltip: 'Italic' },
  {
    id: 'underline',
    icon: UnderlineIcon,
    run: () => formatText('underline'),
    tooltip: 'Underline',
  },
  {
    id: 'strikethrough',
    icon: StrikethroughIcon,
    run: () => formatText('strikeThrough'),
    tooltip: 'Strikethrough',
  },
  { id: 'code', icon: CodeIcon, run: wrapSelectionInCode, tooltip: 'Code' },
] as const;

interface FloatingToolbarProps {
  position: { top: number; left: number };
  onClose: () => void;
}

const FloatingToolbar = ({ position, onClose }: FloatingToolbarProps) => {
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [showReplaceInput, setShowReplaceInput] = useState(false);
  const [selectedStrikeText, setSelectedStrikeText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [replaceComment, setReplaceComment] = useState('');
  const savedRangeRef = useRef<Range | null>(null);

  const applyReplace = () => {
    const orig = selectedStrikeText
      .replace(/[\r\n]+/g, ' ')
      .replace(/~>|~~\}|\|/g, '')
      .trim();
    const repl = replaceText
      .replace(/[\r\n]+/g, ' ')
      .replace(/~>|~~\}|\|/g, '')
      .trim();
    const comm = replaceComment
      .replace(/[\r\n]+/g, ' ')
      .replace(/<<\}|~~\}/g, '')
      .trim();
    if (orig || repl) {
      if (savedRangeRef.current) {
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(savedRangeRef.current);
        }
      }
      const token = `{~~${orig}~>${repl}${comm ? `|${comm}` : ''}~~}`;
      const escaped = token.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      formatText('insertHTML', escaped);
    }
    savedRangeRef.current = null;
    setShowReplaceInput(false);
    setSelectedStrikeText('');
    setReplaceText('');
    setReplaceComment('');
    onClose();
  };

  const applyLink = () => {
    const url = toLinkUrl(linkUrl);
    if (linkUrl.trim() && !url) return;
    if (url) {
      if (savedRangeRef.current) {
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(savedRangeRef.current);
        }
      }
      formatText('createLink', url);
    }
    savedRangeRef.current = null;
    setShowLinkInput(false);
    setLinkUrl('');
    onClose();
  };

  const halfWidth = showReplaceInput ? 220 : showLinkInput ? 160 : 140;
  const maxHalf = Math.max(8, Math.min(halfWidth, window.innerWidth / 2 - 8));
  return (
    <div
      data-block-floating-toolbar=""
      className="nodrag fixed z-[200] flex max-w-[calc(100vw-16px)] items-center gap-0.5 rounded-xl border border-edge bg-panel/95 p-1.5 text-ink shadow-2xl select-none"
      style={{
        top: Math.max(8, position.top),
        left: Math.max(maxHalf, Math.min(position.left, window.innerWidth - maxHalf)),
        transform: 'translateX(-50%)',
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        if (!(event.target instanceof HTMLInputElement)) {
          event.preventDefault();
        }
      }}
    >
      {showReplaceInput ? (
        <div className="flex flex-wrap items-center gap-1.5 px-1 sm:flex-nowrap">
          <GitCompareIcon className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden="true" />
          <input
            type="text"
            value={replaceText}
            onChange={(event) => setReplaceText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyReplace();
              }
              if (event.key === 'Escape') {
                setShowReplaceInput(false);
                setReplaceText('');
                setReplaceComment('');
              }
            }}
            placeholder="Replace with (or leave blank to strike)..."
            aria-label="Replacement words"
            autoFocus
            className="w-44 bg-transparent text-sm text-ink outline-none placeholder:text-ink3"
          />
          <input
            type="text"
            value={replaceComment}
            onChange={(event) => setReplaceComment(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyReplace();
              }
              if (event.key === 'Escape') {
                setShowReplaceInput(false);
                setReplaceText('');
                setReplaceComment('');
              }
            }}
            placeholder="Audit note (optional)..."
            aria-label="Audit comment for replacement"
            className="w-36 border-s border-edge ps-1.5 bg-transparent text-sm text-ink outline-none placeholder:text-ink3"
          />
          <button
            tabIndex={0}
            type="button"
            onClick={applyReplace}
            className="px-1.5 text-xs font-semibold text-good"
          >
            Speculate
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label="Cancel replacement"
            className="rounded p-1 text-ink3 hover:bg-panel2 hover:text-ink"
            onClick={() => {
              setShowReplaceInput(false);
              setReplaceText('');
              setReplaceComment('');
            }}
          >
            <XIcon className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      ) : showLinkInput ? (
        <div className="flex items-center gap-1.5 px-1">
          <LinkIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
          <input
            type="url"
            aria-label="Link URL"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyLink();
              }
              if (event.key === 'Escape') {
                event.stopPropagation();
                setShowLinkInput(false);
                setLinkUrl('');
              }
            }}
            placeholder="Paste link..."
            autoFocus
            className="w-48 bg-transparent text-sm text-ink outline-none placeholder:text-ink3"
          />
          <button
            tabIndex={0}
            type="button"
            onClick={applyLink}
            className="px-1.5 text-xs font-semibold text-accent"
          >
            Apply
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label="Cancel link"
            className="rounded p-1 text-ink3 hover:bg-panel2 hover:text-ink"
            onClick={() => {
              setShowLinkInput(false);
              setLinkUrl('');
            }}
          >
            <XIcon className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          {ACTIONS.map((action) => (
            <ToolbarBtn
              key={action.id}
              tooltip={action.tooltip}
              icon={action.icon}
              onClick={action.run}
            />
          ))}
          <ToolbarBtn
            tooltip="Strike & replace (speculate)"
            icon={GitCompareIcon}
            onClick={() => {
              const sel = window.getSelection();
              const text = sel?.toString() ?? '';
              savedRangeRef.current =
                sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
              setSelectedStrikeText(text);
              setShowReplaceInput(true);
            }}
          />
          <ToolbarBtn
            tooltip="Add link"
            icon={LinkIcon}
            onClick={() => {
              const sel = window.getSelection();
              savedRangeRef.current =
                sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
              setShowLinkInput(true);
            }}
          />
          <ToolbarBtn
            tooltip="Remove link"
            icon={UnlinkIcon}
            onClick={() => formatText('unlink')}
          />
          <button
            tabIndex={0}
            type="button"
            aria-label="Close toolbar"
            onClick={onClose}
            className="rounded p-1 text-ink3 hover:bg-panel2 hover:text-ink"
          >
            <XIcon className="h-3 w-3" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
};

export default FloatingToolbar;
