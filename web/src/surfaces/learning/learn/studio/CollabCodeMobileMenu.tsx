import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  DownloadIcon,
  ListOrderedIcon,
  MinusIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Redo2Icon,
  Undo2Icon,
  WandSparklesIcon,
} from 'lucide-react';
import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { ConsolePopover } from '@/surfaces/career/interview/console/overlays';

export interface CodeDisplay {
  wrap: boolean;
  lineNumbers: boolean;
  fontSize: number;
}

const DEFAULT_DISPLAY: CodeDisplay = { wrap: true, lineNumbers: true, fontSize: 14 };

export function readCodeDisplay(): CodeDisplay {
  try {
    const raw = safeLocalStorage()?.getItem(STORAGE_KEYS.INTERVIEW_CODE_DISPLAY);
    if (!raw) return DEFAULT_DISPLAY;
    const parsed = JSON.parse(raw) as Partial<CodeDisplay>;
    return {
      wrap: typeof parsed.wrap === 'boolean' ? parsed.wrap : true,
      lineNumbers: typeof parsed.lineNumbers === 'boolean' ? parsed.lineNumbers : true,
      fontSize:
        typeof parsed.fontSize === 'number' && Number.isFinite(parsed.fontSize)
          ? Math.max(12, Math.min(20, Math.round(parsed.fontSize)))
          : 14,
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}

const EXTENSIONS: Record<string, string> = {
  javascript: 'js',
  typescript: 'ts',
  python: 'py',
  go: 'go',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  rust: 'rs',
  kotlin: 'kt',
  csharp: 'cs',
  ruby: 'rb',
  swift: 'swift',
};

export function codeFilename(language: string): string {
  return `interview-solution.${EXTENSIONS[language] ?? 'txt'}`;
}

export function CollabCodeMobileMenu({
  open,
  readOnly,
  display,
  viewRef,
  onToggle,
  onClose,
  onFormat,
  onDownload,
  onDisplayChange,
}: {
  open: boolean;
  readOnly: boolean;
  display: CodeDisplay;
  viewRef: RefObject<EditorView | null>;
  onToggle: () => void;
  onClose: () => void;
  onFormat: () => void;
  onDownload: () => void;
  onDisplayChange: Dispatch<SetStateAction<CodeDisplay>>;
}) {
  return (
    <div className="relative ml-auto">
      <button
        tabIndex={0}
        type="button"
        onClick={onToggle}
        aria-label="More code tools"
        aria-expanded={open}
      >
        <MoreHorizontalIcon size={16} /> More
      </button>
      <ConsolePopover
        open={open}
        onClose={onClose}
        align="right"
        width="w-56"
        label="More code tools"
      >
        <div className="collab-code-mobile-menu">
          <strong>Editor</strong>
          <button
            tabIndex={readOnly ? -1 : 0}
            type="button"
            onClick={() => {
              onFormat();
              onClose();
            }}
            disabled={readOnly}
            aria-label="Format code"
          >
            <WandSparklesIcon size={15} /> Format
          </button>
          <button
            tabIndex={readOnly ? -1 : 0}
            type="button"
            onClick={() => {
              if (viewRef.current) undo(viewRef.current);
              onClose();
            }}
            disabled={readOnly}
            aria-label="Undo code edit"
          >
            <Undo2Icon size={15} /> Undo
          </button>
          <button
            tabIndex={readOnly ? -1 : 0}
            type="button"
            onClick={() => {
              if (viewRef.current) redo(viewRef.current);
              onClose();
            }}
            disabled={readOnly}
            aria-label="Redo code edit"
          >
            <Redo2Icon size={15} /> Redo
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onDownload();
              onClose();
            }}
            aria-label="Download code file"
          >
            <DownloadIcon size={15} /> Download
          </button>
          <strong>Display</strong>
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              onDisplayChange((current) => ({ ...current, lineNumbers: !current.lineNumbers }))
            }
            aria-pressed={display.lineNumbers}
            aria-label={display.lineNumbers ? 'Hide line numbers' : 'Show line numbers'}
          >
            <ListOrderedIcon size={15} /> Line numbers {display.lineNumbers ? 'on' : 'off'}
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => onDisplayChange((current) => ({ ...current, wrap: !current.wrap }))}
            aria-pressed={display.wrap}
          >
            Wrap {display.wrap ? 'on' : 'off'}
          </button>
          <div className="collab-code-mobile-menu__font">
            <span>Font size</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                onDisplayChange((current) => ({
                  ...current,
                  fontSize: Math.max(12, current.fontSize - 1),
                }))
              }
              disabled={display.fontSize <= 12}
              aria-label="Decrease code font size"
            >
              <MinusIcon size={14} />
            </button>
            <span>{display.fontSize}</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                onDisplayChange((current) => ({
                  ...current,
                  fontSize: Math.min(20, current.fontSize + 1),
                }))
              }
              disabled={display.fontSize >= 20}
              aria-label="Increase code font size"
            >
              <PlusIcon size={14} />
            </button>
          </div>
        </div>
      </ConsolePopover>
    </div>
  );
}
