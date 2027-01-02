import { lazy, memo, Suspense } from 'react';
import { SearchXIcon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useWrittenNoteCount } from '@/store/persistence/notes';
import { useStarStories } from '@/store/persistence/starStories';
import type { ScratchViewKey } from '@/store/persistence/scratchViews';
import { ScratchCommentsPanel } from '../ScratchCommentsPanel';
import { ScratchRoomsPanel, useScratchRoomRows } from '../ScratchRoomsPanel';
import {
  useScratchActions,
  useScratchMarksState,
  useScratchNotesQuery,
} from '../workspace/scratchWorkspaceContext';
import { ScratchMarkRows, ScratchMarksToolbar } from './ScratchMarkRows';
import { ScratchViewFrame } from './ScratchViewFrame';

const NotesLibraryPanel = lazy(() =>
  import('@/surfaces/learning/learn/notes/NotesLibraryPanel').then((module) => ({
    default: module.NotesLibraryPanel,
  })),
);

const StarStoryBuilder = lazy(() =>
  import('../StarStoryBuilder').then((module) => ({
    default: module.StarStoryBuilder,
  })),
);

function BookmarksView() {
  const { openProblem, browse, jumpToNote } = useScratchActions();
  const marks = useScratchMarksState();
  const { bookmarkRows, rows, query } = marks;
  return (
    <ScratchViewFrame
      view="bookmarks"
      hint={bookmarkRows.length > 0 ? countLabel(bookmarkRows.length, 'problem') : undefined}
      toolbar={
        <ScratchMarksToolbar
          marks={marks}
          label="Search bookmarks"
          visible={bookmarkRows}
          onOpen={openProblem}
        />
      }
    >
      {bookmarkRows.length > 0 ? (
        <ScratchMarkRows rows={bookmarkRows} onOpen={openProblem} onJumpToNote={jumpToNote} />
      ) : rows.some((row) => row.saved) ? (
        <p className="scratch-page__empty">
          <SearchXIcon aria-hidden="true" />
          No bookmark matches “{query.trim()}”.
        </p>
      ) : (
        <div className="scratch-page__empty">
          <p>Save a problem to keep it here for your next session.</p>
          {rows.length === 0 ? (
            <button tabIndex={0} type="button" className="scratch-page__empty-cta" onClick={browse}>
              Browse the library
            </button>
          ) : null}
        </div>
      )}
    </ScratchViewFrame>
  );
}

function TagsView() {
  const { openProblem, jumpToNote } = useScratchActions();
  const marks = useScratchMarksState();
  const { tagRows, tagChips, rows, query, filter, setFilter, tagTotal } = marks;
  return (
    <ScratchViewFrame
      view="tags"
      regionLabel="Your tags"
      hint={
        tagRows.length > 0
          ? `${countLabel(tagRows.length, 'problem')} · ${countLabel(tagTotal, 'tag')}`
          : undefined
      }
      toolbar={
        <>
          <ScratchMarksToolbar
            marks={marks}
            label="Search tagged problems"
            visible={tagRows}
            onOpen={openProblem}
          />
          {tagChips.length > 0 ? (
            <div className="scratch-page__filters" role="group" aria-label="Filter your tags">
              {tagChips.map(({ tag, count }) => (
                <button
                  tabIndex={0}
                  key={tag}
                  type="button"
                  className="scratch-page__filter"
                  aria-pressed={filter === `#${tag}`}
                  onClick={() => setFilter(filter === `#${tag}` ? 'all' : `#${tag}`)}
                >
                  #{tag} <small>{count}</small>
                </button>
              ))}
            </div>
          ) : null}
        </>
      }
    >
      {tagRows.length > 0 ? (
        <ScratchMarkRows rows={tagRows} onOpen={openProblem} onJumpToNote={jumpToNote} />
      ) : rows.some((row) => row.tags.length > 0) ? (
        <p className="scratch-page__empty">
          <SearchXIcon aria-hidden="true" />
          No tagged problem matches
          {query.trim() ? ` “${query.trim()}”` : ' this filter'}.
        </p>
      ) : (
        <p className="scratch-page__empty">
          Add your own tags to group problems by what matters to you.
        </p>
      )}
    </ScratchViewFrame>
  );
}

function NotesView() {
  const { openProblem, setNotesQuery } = useScratchActions();
  const notesQuery = useScratchNotesQuery();
  const written = useWrittenNoteCount();
  return (
    <ScratchViewFrame
      view="notes"
      hint={written > 0 ? `${countLabel(written, 'note')}, newest first` : undefined}
      sensitive
    >
      <div className="scratch-page__notes">
        <Suspense fallback={<div role="status">Loading notes…</div>}>
          <NotesLibraryPanel
            onOpenProblem={openProblem}
            query={notesQuery}
            onQueryChange={setNotesQuery}
            bare
          />
        </Suspense>
      </div>
    </ScratchViewFrame>
  );
}

function StoriesView() {
  const stories = useStarStories();
  return (
    <ScratchViewFrame
      view="stories"
      hint={stories.length > 0 ? countLabel(stories.length, 'story', 'stories') : undefined}
      sensitive
    >
      <Suspense fallback={<div role="status">Loading STAR story bank…</div>}>
        <StarStoryBuilder />
      </Suspense>
    </ScratchViewFrame>
  );
}

function RoomsView() {
  const enabled = useFeatureFlag('memory_rooms');
  const { openRoom } = useScratchActions();
  const rows = useScratchRoomRows();
  return (
    <ScratchViewFrame
      view="rooms"
      hint={rows.length > 0 ? countLabel(rows.length, 'room') : undefined}
    >
      {enabled ? (
        <ScratchRoomsPanel onOpenRoom={openRoom} showEmpty />
      ) : (
        <p className="scratch-page__empty">Memory rooms are not available right now.</p>
      )}
    </ScratchViewFrame>
  );
}

function CommentsView() {
  const enabled = useFeatureFlag('orbit');
  const { accountSyncReady, openProblem, openRoom } = useScratchActions();
  return (
    <ScratchViewFrame view="comments">
      {enabled ? (
        <ScratchCommentsPanel
          ready={accountSyncReady}
          onOpenProblem={openProblem}
          onOpenRoom={openRoom}
          showEmpty
        />
      ) : (
        <p className="scratch-page__empty">Comments are not available right now.</p>
      )}
    </ScratchViewFrame>
  );
}

/**
 * One library view in a scratch pane. Memoized on its key: the stage re-renders
 * on every scratch-note keystroke, and none of these read the scratches.
 */
export const ScratchLibraryView = memo(function ScratchLibraryView({
  view,
}: {
  view: ScratchViewKey;
}) {
  switch (view) {
    case 'bookmarks':
      return <BookmarksView />;
    case 'tags':
      return <TagsView />;
    case 'notes':
      return <NotesView />;
    case 'stories':
      return <StoriesView />;
    case 'rooms':
      return <RoomsView />;
    case 'comments':
      return <CommentsView />;
  }
});
