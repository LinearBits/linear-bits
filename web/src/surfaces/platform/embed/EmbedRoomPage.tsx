import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRightIcon, CheckIcon, CodeXmlIcon, DoorOpenIcon } from 'lucide-react';
import {
  WALK_CELLS,
  WALK_TARGET,
  WALK_FRAMES,
  WALK_INVARIANT,
  type WalkFrame,
} from '@/lib/problem/twoPointerWalk';
import { appOrigin } from '@/lib/env';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { copyText } from '@/platform/clipboard';
import { problemRoomLine, requireProblemRoom } from '@/lib/memory/memoryLanguage';
import './embedRoom.css';

export interface EmbedRoomProps {
  slug?: string;
}

interface EmbedRoom {
  /** The problem the walk solves, as the embed names it. */
  problem: string;
  /** Catalog id of that problem's memory room (`/learn/memory-rooms#p/{id}`). */
  roomId: string;
}

/**
 * The problems this embed can walk, by slug. The Two Pointers hall — a sorted
 * two-pointer walk, Two Sum II's room — is the only one it can draw so far.
 * `two-sum` is the slug the first embeds shipped with, so it names the same
 * room rather than the hash-map Two Sum. Any other slug is a room the embed
 * does not have, never this walk under another name.
 */
const TWO_POINTERS_HALL: EmbedRoom = { problem: 'Two Sum II (sorted)', roomId: 'two-sum-sorted' };
/** The room as its painting draws it, from the memory-language registry. */
const TWO_SUM_II_ROOM = requireProblemRoom('two-sum-sorted');
const EMBED_ROOMS: ReadonlyMap<string, EmbedRoom> = new Map([
  ['two-sum', TWO_POINTERS_HALL],
  ['two-sum-sorted', TWO_POINTERS_HALL],
]);

const UTM = 'utm_source=embed&utm_medium=blog_widget';

function readQuerySlug(): string {
  if (typeof window === 'undefined') return 'two-sum';
  try {
    const raw = new URLSearchParams(window.location.search).get('slug')?.trim();
    return raw && /^[a-z0-9-]+$/i.test(raw) ? raw : 'two-sum';
  } catch {
    return 'two-sum';
  }
}

function EmbedRoomHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="lb-embed-header">
      <div className="lb-embed-brand">
        <span className="lb-embed-brand-mark" aria-hidden="true">
          <DoorOpenIcon size={16} />
        </span>
        <span>
          <strong>BigO City</strong>
          <span>Memory Room</span>
        </span>
      </div>
      {children}
    </header>
  );
}

export function EmbedRoomPage({ slug }: EmbedRoomProps) {
  const [urlSlug, setUrlSlug] = useState(readQuerySlug);
  const effectiveSlug = slug?.trim() || urlSlug;
  const room = EMBED_ROOMS.get(effectiveSlug.toLowerCase()) ?? null;
  const [frameIndex, setFrameIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const sync = () => setUrlSlug(readQuerySlug());
    window.addEventListener('popstate', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsub();
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const frame: WalkFrame = WALK_FRAMES[frameIndex] ?? WALK_FRAMES[0]!;

  const handleNext = () => {
    setFrameIndex((prev) => (prev < WALK_FRAMES.length - 1 ? prev + 1 : 0));
  };

  const handlePrev = () => {
    setFrameIndex((prev) => (prev > 0 ? prev - 1 : WALK_FRAMES.length - 1));
  };

  const copyEmbedSnippet = () => {
    const snippet = `<iframe src="${appOrigin()}/embed/room?slug=${encodeURIComponent(effectiveSlug)}" width="100%" height="480" frameborder="0" title="LinearBits Memory Room: ${room?.problem ?? 'Two Sum'}"></iframe>`;
    void copyText(snippet).then((ok) => {
      if (!ok) return;
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2500);
    });
  };

  if (!room) {
    return (
      <div className="lb-embed-container" data-testid="embed-room-container">
        <EmbedRoomHeader />
        <div className="lb-embed-diorama-frame" role="status">
          <h1 className="lb-embed-room-title">Room not found</h1>
          <p className="lb-embed-paradox">
            No embeddable memory room is called &ldquo;{effectiveSlug}&rdquo;. Check the slug in the
            embed code.
          </p>
        </div>
        <footer className="lb-embed-footer">
          <a
            href={`${memoryHubPath('rooms')}?${UTM}`}
            target="_blank"
            rel="noopener noreferrer"
            className="lb-embed-cta-link"
          >
            Explore the memory rooms on LinearBits <ArrowUpRightIcon size={15} aria-hidden="true" />
          </a>
        </footer>
      </div>
    );
  }

  return (
    <div className="lb-embed-container" data-testid="embed-room-container">
      <EmbedRoomHeader>
        <button
          tabIndex={0}
          type="button"
          onClick={copyEmbedSnippet}
          className="lb-embed-snippet-btn"
          aria-label="Copy embed iframe"
        >
          {copied ? (
            <CheckIcon size={15} aria-hidden="true" />
          ) : (
            <CodeXmlIcon size={16} aria-hidden="true" />
          )}
          <span>{copied ? 'Iframe Copied' : 'Embed in Blog'}</span>
        </button>
        <span className="sr-only" role="status">
          {copied ? 'Embed code copied' : ''}
        </span>
      </EmbedRoomHeader>

      <div className="lb-embed-diorama-frame">
        <h1 className="lb-embed-room-title">
          {TWO_SUM_II_ROOM.topic.hall}: {TWO_SUM_II_ROOM.title} room
        </h1>
        <p className="lb-embed-room-problem">{room.problem}</p>
        <p className="lb-embed-room-problem">{problemRoomLine(TWO_SUM_II_ROOM)}</p>
        <p className="lb-embed-paradox">&ldquo;{TWO_SUM_II_ROOM.cue}&rdquo;</p>

        <div className="lb-embed-cells" aria-label="Visual two pointer array cells">
          {WALK_CELLS.map((val, idx) => {
            const isL = frame.l === idx;
            const isR = frame.r === idx;
            return (
              <div
                key={idx}
                className={`lb-embed-cell ${isL ? 'active-l' : ''} ${isR ? 'active-r' : ''}`}
                data-testid={`embed-cell-${idx}`}
              >
                {isL && <span className="lb-embed-pointer-tag tag-l">L</span>}
                {isR && <span className="lb-embed-pointer-tag tag-r">R</span>}
                {val}
              </div>
            );
          })}
        </div>

        <div className="lb-embed-math-status" data-testid="embed-math-status">
          Step {frameIndex + 1}/{WALK_FRAMES.length}: {WALK_CELLS[frame.l]} + {WALK_CELLS[frame.r]}{' '}
          = <strong>{frame.sum}</strong> (Target {WALK_TARGET}) &mdash;{' '}
          {frame.verdict === 'gt' && 'Too Big: Move R Left'}
          {frame.verdict === 'lt' && 'Too Small: Move L Right'}
          {frame.verdict === 'hit' && 'Target Hit! Invariant Preserved.'}
        </div>

        <div className="lb-embed-controls">
          <button
            tabIndex={0}
            type="button"
            onClick={handlePrev}
            className="lb-embed-btn"
            aria-label="Previous step"
          >
            ← Previous
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={handleNext}
            className="lb-embed-btn"
            aria-label="Next step"
          >
            Next Step →
          </button>
        </div>
      </div>

      <div className="lb-embed-invariant-box">
        <strong>Memory Palace Invariant:</strong> {WALK_INVARIANT}
      </div>

      <footer className="lb-embed-footer">
        <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
          Interactive visual learning powered by LinearBits
        </span>
        <a
          href={`${memoryHubPath('rooms')}?${UTM}#p/${encodeURIComponent(room.roomId)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="lb-embed-cta-link"
        >
          Open the full room in BigO City <ArrowUpRightIcon size={15} aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
