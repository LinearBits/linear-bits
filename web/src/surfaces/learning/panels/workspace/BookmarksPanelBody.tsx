import { BookmarkIcon, BookmarkPlusIcon, Trash2Icon } from 'lucide-react';

import {
  useCanvasFrame,
  Btn,
  EmptyState,
  nodeIconGlyph,
  Pill,
  Row,
  Section,
  TextInput,
} from '@/surfaces/collaboration/canvas';
/** #41 Bookmarks: annotate any frame and jump back to it. */
export function BookmarksPanelBody() {
  const { player, frames } = useCanvasFrame();
  const entries = [...player.bookmarks.entries()].sort((a, b) => a[0] - b[0]);
  const marked = player.bookmarks.has(player.index);
  return (
    <div className="workspace-panel workspace-panel--bookmarks nodrag flex flex-col gap-2">
      <Btn
        variant={marked ? 'ghost' : 'primary'}
        size="sm"
        // Marking an already-marked step rewrote it with the frame's default
        // note, silently discarding whatever the learner had typed.
        onClick={() => {
          if (marked) return;
          player.setBookmark(player.index, frames[player.index]?.move.note ?? '');
        }}
        disabled={marked}
        icon={<BookmarkPlusIcon className={nodeIconGlyph} />}
        className="self-start"
      >
        {marked ? `Step ${player.index + 1} marked` : `Mark step ${player.index + 1}`}
      </Btn>
      {entries.length === 0 ? (
        <EmptyState
          icon={<BookmarkIcon />}
          title="No bookmarks"
          hint="Mark a frame to annotate it and jump back."
        />
      ) : (
        <Section title="Bookmarks" bordered={false} right={<Pill>{entries.length}</Pill>}>
          <div className="workspace-bookmark-list flex flex-col">
            {entries.map(([i, note]) => (
              <Row
                key={i}
                className="workspace-bookmark-row items-center gap-1.5 border-t border-edge border-l-transparent py-1.5 first:border-t-0"
              >
                <Pill
                  active={i === player.index}
                  onClick={() => player.goTo(i)}
                  title="jump to frame"
                >
                  #{i + 1}
                </Pill>
                <TextInput
                  value={note}
                  onChange={(e) => player.setBookmark(i, e.target.value)}
                  placeholder="note…"
                  className="min-w-0 flex-1 border-transparent bg-transparent px-0 py-0 focus:border-transparent"
                />
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => player.removeBookmark(i)}
                  className="nodrag shrink-0 text-ink3 hover:text-bad"
                  aria-label="remove bookmark"
                >
                  <Trash2Icon className={nodeIconGlyph} />
                </button>
              </Row>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
