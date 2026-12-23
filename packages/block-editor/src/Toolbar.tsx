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
    className="toolbar-btn rounded-md p-1.5 text-slate-400 transition-all duration-100 hover:bg-white/10 hover:text-white"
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

  return (
    <div
      data-block-floating-toolbar=""
      className="nodrag fixed z-[200] flex items-center gap-0.5 rounded-xl border border-slate-700/30 bg-slate-900/95 p-1.5 text-slate-100 shadow-2xl select-none"
      style={{
        top: Math.max(8, position.top),
        left: Math.max(120, Math.min(position.left, window.innerWidth - 120)),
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
        <div className="flex items-center gap-1.5 px-1">
          <GitCompareIcon className="h-3.5 w-3.5 text-emerald-400" />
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
            className="w-44 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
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
            className="w-36 border-l border-slate-700/60 pl-1.5 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
          />
          <button
            tabIndex={0}
            type="button"
            onClick={applyReplace}
            className="px-1.5 text-xs font-semibold text-emerald-400"
          >
            Speculate
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label="Cancel replacement"
            onClick={() => {
              setShowReplaceInput(false);
              setReplaceText('');
              setReplaceComment('');
            }}
          >
            <XIcon className="h-3 w-3" />
          </button>
        </div>
      ) : showLinkInput ? (
        <div className="flex items-center gap-1.5 px-1">
          <LinkIcon className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="url"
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
            className="w-48 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
          />
          <button
            tabIndex={0}
            type="button"
            onClick={applyLink}
            className="px-1.5 text-xs font-semibold text-blue-400"
          >
            Apply
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label="Cancel link"
            onClick={() => {
              setShowLinkInput(false);
              setLinkUrl('');
            }}
          >
            <XIcon className="h-3 w-3" />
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
            className="p-1 text-slate-500"
          >
            <XIcon className="h-3 w-3" />
          </button>
        </>
      )}
    </div>
  );
};

export default FloatingToolbar;
