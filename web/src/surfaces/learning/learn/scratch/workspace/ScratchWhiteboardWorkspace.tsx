import { lazy, Suspense, useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { RotateCcwIcon, DownloadIcon } from 'lucide-react';
import {
  type ScratchItem,
  updateScratch,
  downloadScratch,
} from '@/store/persistence/multiScratchStore';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { useToast } from '@/shell/ToastProvider';
import { ScratchBindingChips } from './ScratchBindingChips';

const NativeWhiteboardSurface = lazy(() =>
  import('@/surfaces/career/interview/board/NativeWhiteboardSurface').then((module) => ({
    default: module.NativeWhiteboardSurface,
  })),
);

function parseWhiteboardContent(content: string): WhiteboardPayload | undefined {
  if (!content) return undefined;
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object') {
      return parsed as WhiteboardPayload;
    }
  } catch {
    // ignore
  }
  return undefined;
}

const EMPTY_WHITEBOARD: WhiteboardPayload = { elements: [], strokes: [], sysElements: [] };
/** Own writes still allowed to echo back through the store; older ones are history. */
const OWN_WRITE_MEMORY = 16;

export function ScratchWhiteboardWorkspace({ scratch }: { scratch: ScratchItem }) {
  const toast = useToast();
  const [resetRev, setResetRev] = useState(0);
  const isResettingRef = useRef(false);
  // The surface reads `initialData` once per mount (it is keyed below), and every
  // edit writes `scratch.content` back — parsing the whole scene again on each
  // one is wasted work, so the parse happens once per mount or reset.
  const contentRef = useRef(scratch.content);
  contentRef.current = scratch.content;
  /**
   * Contents this view wrote (or already shows). The store echoes each write
   * back as `scratch.content`; anything else came from another view of this
   * board — a second tab, or Quick Scratch over the page — and has to be
   * applied, or this view's next stroke saves its stale drawing over it.
   */
  const ownContentRef = useRef<Set<string>>(new Set([scratch.content]));
  const remoteRevRef = useRef(0);
  const [remote, setRemote] = useState<{ rev: number; data: WhiteboardPayload } | null>(null);

  const rememberOwnContent = useCallback((content: string) => {
    const own = ownContentRef.current;
    own.delete(content);
    own.add(content);
    while (own.size > OWN_WRITE_MEMORY) {
      const oldest = own.values().next().value;
      if (oldest === undefined) break;
      own.delete(oldest);
    }
  }, []);

  const initialData = useMemo((): WhiteboardPayload | undefined => {
    void resetRev;
    return parseWhiteboardContent(contentRef.current);
  }, [resetRev]);

  useEffect(() => {
    const content = scratch.content;
    if (ownContentRef.current.has(content)) return;
    const data = content.trim() ? parseWhiteboardContent(content) : EMPTY_WHITEBOARD;
    // From here the board on screen is this content; earlier own writes no
    // longer describe it, so one coming back later is a real change.
    ownContentRef.current = new Set([content]);
    if (!data) return;
    remoteRevRef.current += 1;
    setRemote({ rev: remoteRevRef.current, data });
  }, [scratch.content]);

  const handleChange = useCallback(
    (payload: WhiteboardPayload) => {
      if (isResettingRef.current) return;
      try {
        const serialized = JSON.stringify(payload);
        if (serialized !== contentRef.current) {
          rememberOwnContent(serialized);
          updateScratch(scratch.id, { content: serialized });
        }
      } catch {
        // ignore
      }
    },
    [rememberOwnContent, scratch.id],
  );

  // Swaps the whole board in one step and remounts the surface on it. The
  // flush the outgoing surface sends on unmount is skipped (`isResettingRef`).
  const replaceBoard = (content: string) => {
    isResettingRef.current = true;
    contentRef.current = content;
    rememberOwnContent(content);
    // The remounted surface seeds from `content`, not from a remote it saw before.
    setRemote(null);
    updateScratch(scratch.id, { content });
    setResetRev((r) => r + 1);
  };
  const surfaceData = remote?.data ?? initialData;

  // Reset wipes the drawing and the surface's own undo history, so — like
  // Clear and Reset on the code pad — the board it replaces comes back on Undo.
  const handleClear = () => {
    const previous = contentRef.current;
    replaceBoard('');
    if (!previous.trim()) return;
    toast.push('Whiteboard reset.', 'info', {
      label: 'Undo',
      onClick: () => replaceBoard(previous),
    });
  };

  useEffect(() => {
    if (isResettingRef.current) {
      isResettingRef.current = false;
    }
  }, [resetRev]);

  return (
    <div className="scratch-whiteboard-workspace flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {/* Top Workspace Toolbar */}
      <div className="scratch-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-edge/60 bg-panel/40 px-4 py-2 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-3">
          <input
            type="text"
            aria-label="Whiteboard title"
            value={scratch.title}
            onChange={(e) => updateScratch(scratch.id, { title: e.target.value })}
            placeholder="Whiteboard Title"
            className="h-7 min-w-[140px] max-w-[280px] rounded border border-transparent bg-transparent px-1.5 text-sm font-semibold text-ink outline-none transition-colors hover:border-edge focus:border-accent focus:bg-bg/80"
          />

          <ScratchBindingChips scratch={scratch} />
        </div>

        <div className="flex items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={() => downloadScratch(scratch)}
            className="flex h-7 items-center gap-1 rounded-md border border-edge/60 bg-panel px-2.5 text-xs text-ink3 transition-colors hover:border-edge hover:text-ink"
            title="Export whiteboard JSON"
          >
            <DownloadIcon className="h-3 w-3" />
            <span>Export</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={handleClear}
            className="flex h-7 items-center gap-1 rounded-md border border-edge/60 bg-panel px-2.5 text-xs text-ink3 transition-colors hover:border-edge hover:text-ink"
            title="Reset canvas"
          >
            <RotateCcwIcon className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="relative flex-1 min-h-[350px] w-full overflow-hidden">
        <Suspense fallback={<div role="status">Loading whiteboard…</div>}>
          <NativeWhiteboardSurface
            key={`${scratch.id}-${resetRev}`}
            {...(surfaceData ? { initialData: surfaceData } : {})}
            remoteRev={remote?.rev ?? 0}
            onChange={handleChange}
            flushOnUnmount
            dark={true}
            className="h-full w-full"
          />
        </Suspense>
      </div>
    </div>
  );
}
