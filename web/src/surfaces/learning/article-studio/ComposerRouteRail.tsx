import { useRef, useState, type Ref } from 'react';
import { DoorOpenIcon, PanelRightCloseIcon, SearchIcon, XIcon } from 'lucide-react';
import type { ArticleCastMember } from './articleDrafts';
import type { ArticleSceneBlock } from './articleDocFormat';
import { PANEL, ROOM_CHIP } from './composerStyles';
import { countOf } from './format';
import { safeArticleAssetSrc } from './shared';

/** The composer's memory route at a glance: every room in reading order, with its cast. */
export function ComposerRouteRail({
  scenes,
  readingMinutes,
  coverLead,
  onAddRoom,
  onJumpToRoom,
  onHide,
  hideButtonRef,
}: {
  scenes: readonly ArticleSceneBlock[];
  readingMinutes: number;
  coverLead: ArticleCastMember;
  onAddRoom: () => void;
  onJumpToRoom: (index: number) => void;
  onHide: () => void;
  hideButtonRef: Ref<HTMLButtonElement>;
}) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  const visible = scenes
    .map((scene, index) => ({ scene, index }))
    .filter(({ scene }) =>
      [String(scene.stop).padStart(2, '0'), scene.room, scene.beat, scene.cast, scene.supportCast]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  const clear = () => {
    setQuery('');
    search.current?.focus();
  };
  return (
    <aside
      aria-label="Memory room route"
      className={`${PANEL} flex min-w-0 flex-col gap-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-warn">
            Memory route
          </span>
          <h2 className="text-base font-bold tabular-nums text-ink">
            {countOf(scenes.length, 'room')} · {readingMinutes} min
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button tabIndex={0} type="button" onClick={onAddRoom} className={ROOM_CHIP}>
            <DoorOpenIcon size={13} aria-hidden="true" />
            Add room
          </button>
          <button
            tabIndex={0}
            type="button"
            ref={hideButtonRef}
            onClick={onHide}
            aria-label="Hide the memory route"
            title="Hide the memory route"
            className="inline-flex size-9 items-center justify-center rounded-md border border-edge text-ink3 hover:bg-panelup hover:text-ink pointer-coarse:size-11"
          >
            <PanelRightCloseIcon size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      {scenes.length || query ? (
        <div className="flex min-h-9 min-w-0 items-center gap-2 rounded-md border border-edge bg-bg px-2 text-ink2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 pointer-coarse:min-h-11">
          <SearchIcon size={14} aria-hidden className="shrink-0" />
          <input
            type="search"
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                event.stopPropagation();
                clear();
              } else if (event.key === 'Enter' && visible[0]) {
                event.preventDefault();
                onJumpToRoom(visible[0].index);
              }
            }}
            aria-label="Search the memory route"
            placeholder="Find a room, beat or character"
            className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none pointer-coarse:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              tabIndex={0}
              type="button"
              aria-label="Clear route search"
              onClick={clear}
              className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-panel2 pointer-coarse:size-11"
            >
              <XIcon size={14} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
      {query ? (
        <p role="status" className="text-xs tabular-nums text-ink2">
          {visible.length
            ? `${visible.length} of ${countOf(scenes.length, 'room')}`
            : 'No rooms match this search.'}
        </p>
      ) : null}
      {scenes.length ? (
        <ol className="flex flex-col gap-2">
          {visible.map(({ scene, index }) => {
            const art = safeArticleAssetSrc(scene.art);
            const leads = scene.cast === coverLead || scene.supportCast === coverLead;
            return (
              <li key={`${scene.locus}-${index}`}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onJumpToRoom(index)}
                  className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-md border border-edge bg-bg p-2 text-start hover:border-edge2"
                >
                  <span className="relative h-10 w-16 flex-none overflow-hidden rounded-md bg-panel2">
                    {art ? <img src={art} alt="" className="h-full w-full object-cover" /> : null}
                    <span className="absolute start-1 top-0.5 rounded bg-black/55 px-0.5 text-[10px] font-bold tabular-nums text-white">
                      {String(scene.stop).padStart(2, '0')}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 basis-24">
                    <strong className="block truncate text-xs text-ink">
                      {scene.room || 'Untitled room'}
                    </strong>
                    <span className="block truncate text-[11px] text-ink3">
                      {scene.beat || 'Add a beat'}
                    </span>
                  </span>
                  <span
                    className={`max-w-full break-words text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                      leads ? 'bg-goodbg text-good' : 'bg-panel2 text-ink3'
                    }`}
                    title={leads ? 'Cover lead acts here' : 'Cover lead is absent'}
                  >
                    {scene.cast}
                    {scene.supportCast ? ` + ${scene.supportCast}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-xs text-ink3">
          No rooms yet. Add a section with a memory room, or type <code>/room</code> in the editor.
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-ink3">
        Rooms are numbered in reading order and keep their stop number once published. The cover
        lead should act in most rooms.
      </p>
    </aside>
  );
}
