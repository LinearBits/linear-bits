import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { countLabel } from '@/lib/utils/plural';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { parseSceneHash, writeSceneHash } from '@/lib/navigation/sceneRoute';
import { BookPagesFrame, BookSpreadShell } from '@/surfaces/learning/book';
import { useLockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { SCENE_BOOK_PROMISE } from '@/lib/seo/site';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { SharePageButton } from '@/surfaces/learning/learn/share/SharePageButton';
import { useBookAppearancePrefs } from '@/store/user-prefs/bookAppearancePrefs';
import { useSceneNotesRolled } from '@/store/user-prefs/sceneNotesPrefs';
import { buildSceneSpreads } from './sceneBookSpreads';
import type { SceneBookEntry, SceneTopicId } from './sceneBookTypes';
import { resolveSceneBookProblemId } from './sceneBookIndex';
import {
  SCENE_BOOK_TOPIC_META,
  loadSceneBookTopicEntries,
  locateSceneBookProblem,
} from './sceneBookVolumeLoaders';
import { SceneLeaf } from './SceneLeaf';
import './scene-book.css';

export { buildSceneSpreads } from './sceneBookSpreads';

const FIRST_TOPIC = SCENE_BOOK_TOPIC_META[0]!;

function readSceneTarget(): string | undefined {
  if (typeof location === 'undefined') return undefined;
  return parseSceneHash(location.hash)?.problemId;
}

/** Scene Book body — lazy-loaded so browse chrome does not pay for the spreads. */
export function SceneBookContent() {
  const lockHold = useLockHold();
  const accessLine =
    lockHold === 'pending'
      ? 'Checking your plan…'
      : lockHold === 'unconfirmed'
        ? 'We could not confirm your plan just now. Nothing was charged.'
        : SCENE_BOOK_PROMISE;
  const [appearance] = useBookAppearancePrefs();
  const [notesRolled, setNotesRolled] = useSceneNotesRolled();
  const volumesId = useId();
  const spreadId = `${volumesId}-spread`;
  const [topicId, setTopicId] = useState<SceneTopicId>(FIRST_TOPIC.id);
  const [spreadIndex, setSpreadIndex] = useState(0);
  const spreadRef = useRef<HTMLDivElement>(null);
  const [entries, setEntries] = useState<readonly SceneBookEntry[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  /**
   * A RESOLVED-EMPTY volume is a closed book (flag down, load failure, or a
   * leftover auth denial mapped to `[]`). Every real volume has spreads, so
   * zero entries after a successful load means unavailable — not a book with
   * no problems, and not a Pro wall.
   */
  const loadDenied = entries !== null && entries.length === 0;
  const retryVolume = () => {
    setEntries(null);
    setLoadAttempt((current) => current + 1);
  };
  const retryReadout = (
    <button type="button" className="scene-book__unlock" onClick={retryVolume}>
      Couldn&apos;t load this volume — pick any volume to retry
    </button>
  );
  /**
   * Spread to open once the volume finishes loading (deep links / history).
   * `linkToken` names the deep link that queued it, so a volume arriving for a
   * superseded link cannot report that link as landed.
   */
  const pendingSpreadRef = useRef<{ spread: number; linkToken: number | null } | null>(null);
  /**
   * A deep link resolves asynchronously (the locator fetches the link's
   * volume), so the default volume usually arrives first. This holds the URL
   * rewrite until the link has landed — otherwise it rewrites the hash to
   * spread 0 and the emitter re-enters `sync` with the problem it invented.
   *
   * It is STATE, not a ref, and is cleared in the same batch as the spread it
   * belongs to. A ref cannot work here: clearing it mutates immediately while
   * React has only *scheduled* the new spread, so a passive effect still
   * holding the previous spread would flush against an already-cleared flag and
   * rewrite the hash. As state, every effect reads its own commit's value.
   */
  const [linkPending, setLinkPending] = useState(false);
  const linkTokenRef = useRef(0);
  /**
   * The problem id this component is writing to the hash right now. The URL
   * emitter calls `sync` synchronously, so the page-turn rewrite would echo
   * back as a "deep link" to the spread already on screen — a re-locate, two
   * extra renders, a refetch once the topic cache lapsed, and a snap-back if
   * the reader turned again while that refetch was in flight.
   */
  const selfWriteRef = useRef<string | null>(null);
  const topicIdRef = useRef(topicId);
  topicIdRef.current = topicId;

  const topic = SCENE_BOOK_TOPIC_META.find((candidate) => candidate.id === topicId) ?? FIRST_TOPIC;
  const spreads = useMemo(() => (entries ? buildSceneSpreads(entries) : []), [entries]);
  const spread = spreads[spreadIndex] ?? spreads[0];
  const left = spread?.[0];
  const right = spread?.[1];
  const lastSpread = Math.max(0, spreads.length - 1);
  const firstProblemNumber = left && entries ? entries.indexOf(left) + 1 : 1;
  // Tab strip reads this — the open left-page problem, not a static book label.
  useAppHeader({ title: left?.problem.title?.trim() || 'Scene Book' });

  const openTopic = (nextTopicId: SceneTopicId) => {
    // Reselecting the open volume is a no-op — unless its load failed or came
    // back closed, where the same tab is the one-click retry the notice offers.
    if (nextTopicId === topicId && !loadFailed && !loadDenied) return;
    // A volume tab supersedes a deep link still resolving. Left in flight, its
    // pending spread was overwritten here and never consumed, so `linkPending`
    // latched true and the hash stopped following page turns.
    linkTokenRef.current += 1;
    setLinkPending(false);
    pendingSpreadRef.current = { spread: 0, linkToken: null };
    setTopicId(nextTopicId);
    setSpreadIndex(0);
    setEntries(null);
    setLoadAttempt((current) => current + 1);
  };

  /**
   * Releases the URL rewrite. Call it in the SAME batch as the spread it
   * describes, and only for the link that is still current: clearing when a
   * cross-topic link merely *schedules* the volume — or when a superseded
   * link's volume arrives — reopens the window that clobbers the target.
   */
  const settleLink = useRef((token: number) => {
    if (token !== linkTokenRef.current) return;
    setLinkPending(false);
  }).current;

  // Each volume is its own fetch. Switching topics (or the first open) loads only
  // that volume's prose and art — not the other eighteen. Seeded caches (tests)
  // resolve on a microtask; production volumes come from GET /api/learn/scenes.
  useEffect(() => {
    let cancelled = false;
    // Covers every path that changes the topic — the volume tabs and a deep link
    // that jumps volumes — so a retry never opens under a stale failure notice.
    setLoadFailed(false);
    void loadSceneBookTopicEntries(topicId).then(
      (loaded) => {
        // `topicIdRef` moves during render, before this effect's cleanup runs:
        // a previous volume resolving in that gap must not consume the pending
        // spread of the deep link that just switched topics.
        if (cancelled || topicIdRef.current !== topicId) return;
        const pending = pendingSpreadRef.current;
        pendingSpreadRef.current = null;
        setEntries(loaded);
        const max = Math.max(0, buildSceneSpreads(loaded).length - 1);
        if (pending) {
          setSpreadIndex(Math.min(pending.spread, max));
          // This load is the tail of a cross-topic deep link — the spread is on
          // screen now, so the URL may speak again. The FIRST load carries no
          // pending spread and must not settle: a deep link is still in flight
          // behind it. A volume tab (`linkToken: null`) settles nothing.
          if (pending.linkToken != null) settleLink(pending.linkToken);
        } else {
          setSpreadIndex((current) => Math.min(current, max));
        }
      },
      () => {
        // The chunk never arrived. Without this the book sits on "Loading volume"
        // forever with both pager buttons disabled and no way to report it.
        if (!cancelled && topicIdRef.current === topicId) setLoadFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [topicId, loadAttempt, settleLink]);

  // Deep links land on a problem's spread; back/forward and jumps from a problem
  // surface move the book while it stays mounted. writeAppUrl's emitter and popstate
  // are separate seams — a watcher needs both to see every change.
  useEffect(() => {
    // Every state write happens after the awaits, never inside a setState
    // updater: a topic that resolves back to the one already open must not
    // strand `entries` at null with no load in flight.
    const land = async (problemId: string, token: number) => {
      const stale = () => token !== linkTokenRef.current;
      const found = await locateSceneBookProblem(problemId);
      if (stale()) return;
      if (!found) {
        // Not a spread after all — the URL may canonicalise itself.
        settleLink(token);
        return;
      }
      pendingSpreadRef.current = { spread: found.spread, linkToken: token };
      if (topicIdRef.current !== found.topicId) {
        // The [topicId] effect loads the volume, consumes pendingSpreadRef and
        // settles the link once the spread is actually on screen.
        setEntries(null);
        setTopicId(found.topicId);
        return;
      }
      // Same volume already mounted — jump without a reload flicker.
      const loaded = await loadSceneBookTopicEntries(found.topicId);
      if (stale()) return;
      const max = Math.max(0, buildSceneSpreads(loaded).length - 1);
      pendingSpreadRef.current = null;
      setEntries(loaded);
      setSpreadIndex(Math.min(found.spread, max));
      settleLink(token);
    };

    const sync = () => {
      const problemId = resolveSceneBookProblemId(readSceneTarget());
      if (!problemId || problemId === selfWriteRef.current) return;
      const token = (linkTokenRef.current += 1);
      setLinkPending(true);
      // A rejected locate/volume import must still release the URL rewrite —
      // otherwise linkPending latches and the hash is never re-synced again.
      void land(problemId, token).catch(() => settleLink(token));
    };
    sync();
    const unsubscribe = subscribeAppUrl(sync);
    window.addEventListener('popstate', sync);
    return () => {
      // Nothing in flight may write after unmount — bump past every token.
      linkTokenRef.current += 1;
      unsubscribe();
      window.removeEventListener('popstate', sync);
    };
    // settleLink is `useRef(...).current` — one identity for the component's life,
    // so listing it keeps this mount-only without the lint rule having to guess.
  }, [settleLink]);

  // Keep the URL shareable as the learner turns pages (replace, so no history spam).
  // Only rewrite when the hash points off this spread: a deep link to the RIGHT page
  // must survive, and an untouched URL keeps its query string.
  const spreadIds = spread?.map((entry) => entry.problem.id).join(' ') ?? '';
  useEffect(() => {
    if (typeof location === 'undefined' || !spreadIds) return;
    // A deep link is still resolving — rewriting now would clobber its target
    // and feed the emitter the wrong problem. Reading the committed value (not
    // a ref) is what makes this hold: an effect flushing late for an older
    // spread still sees the `true` that was current when that spread rendered.
    if (linkPending) return;
    const open = spreadIds.split(' ').filter(Boolean);
    const first = open[0];
    if (!first) return;
    // parseSceneHash returns null off the scene route, so this never hijacks another page.
    const target = parseSceneHash(location.hash);
    if (!target) return;
    // The hash may carry a catalog alias of a spread id (`imp-59-coin-change`
    // for `coin-change`); resolving it keeps a right-hand alias link alone too.
    const landed = resolveSceneBookProblemId(target.problemId) ?? target.problemId;
    if (landed && open.includes(landed)) return;
    selfWriteRef.current = first;
    try {
      writeSceneHash(first, { replace: true });
    } finally {
      selfWriteRef.current = null;
    }
  }, [spreadIds, linkPending]);

  const move = (direction: -1 | 1) => {
    setSpreadIndex((current) => Math.min(lastSpread, Math.max(0, current + direction)));
  };

  useLayoutEffect(() => {
    if (!spreadRef.current) return;
    spreadRef.current.scrollTop = 0;
    spreadRef.current.scrollLeft = 0;
  }, [spreadIndex, topicId, entries]);

  // The rolled state swaps the leaf grid (notes column ⇄ full-width art), which
  // no CSS transition can interpolate. A view transition morphs the plates and
  // rolls the sheet away instead; where unsupported (or motion is reduced) the
  // grid-row transition in scene-book.css still carries the roll.
  const toggleNotes = () => {
    const next = !notesRolled;
    const startViewTransition =
      typeof document === 'undefined'
        ? undefined
        : (
            document as Document & {
              startViewTransition?: (update: () => void) => { finished?: Promise<unknown> };
            }
          ).startViewTransition?.bind(document);
    if (
      !startViewTransition ||
      readReducedMotion() ||
      window.matchMedia('(pointer: coarse)').matches
    ) {
      setNotesRolled(next);
      return;
    }
    // The snapshot the VT animates is the post-update layout, so the element's
    // own roll/rotate transitions must not still be running underneath it —
    // they would be captured mid-flight and snap when the VT hands back.
    // `data-scene-roll` zeroes them for the length of the transition.
    document.documentElement.dataset.sceneRoll = 'vt';
    const done = () => {
      delete document.documentElement.dataset.sceneRoll;
    };
    const transition = startViewTransition(() => flushSync(() => setNotesRolled(next)));
    void Promise.resolve(transition?.finished).then(done, done);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Alt+Arrow and Cmd+Arrow are the browser's Back/Forward, not a page turn.
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') move(-1);
    else if (event.key === 'ArrowRight') move(1);
    else return;
    event.preventDefault();
  };

  // Manual activation: arrows only move focus, Enter/Space opens the volume —
  // each volume is its own chunk, so arrowing past one must not load it.
  const onVolumeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const tabs = Array.from(
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
    );
    const index = tabs.indexOf(event.currentTarget);
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next]?.focus();
  };

  // Keyed per problem: the leaf slots are reused across page turns, so an
  // uncontrolled `<details>` opened on one problem stayed open on the next.
  const renderLeaf = (entry: SceneBookEntry) => (
    <SceneLeaf
      key={entry.problem.id}
      entry={entry}
      notesRolled={notesRolled}
      onToggleNotes={toggleNotes}
    />
  );

  return (
    <div className="scene-book-page__stage min-h-0 flex-1">
      <BookSpreadShell
        theme={appearance.theme}
        typeSize={appearance.typeSize}
        ariaLabel="Problem memory scene book"
        className="scene-book"
        pagesClassName="scene-book__paper"
      >
        <header className="scene-book__masthead">
          <div>
            <span className="scene-book__kicker">
              <Sparkles aria-hidden="true" /> Scene Book
            </span>
            <h1>Coding problems in pictures</h1>
            <p className="scene-book__access">{accessLine}</p>
            <p>{topic.blurb}</p>
            {SCENE_BOOK_TOPIC_META.length > 1 ? (
              <div className="scene-book__volumes" role="tablist" aria-label="Scene Book volumes">
                {SCENE_BOOK_TOPIC_META.map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    role="tab"
                    className="scene-book__volume"
                    aria-selected={candidate.id === topic.id}
                    aria-controls={spreadId}
                    tabIndex={candidate.id === topic.id ? 0 : -1}
                    onClick={() => openTopic(candidate.id)}
                    onKeyDown={onVolumeKeyDown}
                  >
                    {candidate.title}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="scene-book__edition">
            <span>{topic.title}</span>
            <strong>
              {/* `[]` is truthy, so the denied case must be tested FIRST. */}
              {loadDenied
                ? 'Unavailable'
                : entries
                  ? countLabel(entries.length, 'problem')
                  : loadFailed
                    ? 'Unavailable'
                    : 'Loading…'}
            </strong>
            <small>Related problems appear side by side</small>
            <SharePageButton
              surface="memory_scenes"
              title={left ? `${left.problem.title} — Scene Book` : 'Scene Book — LinearBits'}
              text={
                left
                  ? `Explore ${left.problem.title} in Scene Book on LinearBits Learn.`
                  : 'Explore illustrated coding problems in Scene Book on LinearBits Learn.'
              }
            />
          </div>
        </header>

        <div
          ref={spreadRef}
          id={spreadId}
          role={SCENE_BOOK_TOPIC_META.length > 1 ? 'tabpanel' : undefined}
          className="scene-book__spread"
          tabIndex={0}
          onKeyDown={onKeyDown}
          aria-label={
            spreads.length === 0
              ? 'Scene Book spread, loading'
              : `Scene Book spread ${spreadIndex + 1} of ${spreads.length}`
          }
        >
          <BookPagesFrame
            className="scene-book__pages"
            leftClassName="scene-book__leaf scene-book__leaf--left"
            rightClassName="scene-book__leaf scene-book__leaf--right"
            leftLabel={left ? `${left.problem.title} scene page` : 'Empty scene page'}
            rightLabel={right ? `${right.problem.title} scene page` : 'Empty scene page'}
            left={left ? renderLeaf(left) : null}
            right={
              right ? (
                renderLeaf(right)
              ) : (
                // An odd page count leaves the LAST right-hand leaf blank, and
                // this promised a "Next scene" that does not exist. Only say it
                // when another spread follows.
                <div className="scene-book__blank">
                  {spreadIndex < spreads.length - 1 ? 'Next scene' : 'End of volume'}
                </div>
              )
            }
          />
        </div>

        <footer className="scene-book__pagination" aria-label="Scene Book pagination">
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={spreads.length === 0 || spreadIndex === 0}
            aria-label="Previous scene spread"
          >
            <ChevronLeft aria-hidden="true" /> Previous
          </button>
          <div aria-live="polite">
            <strong>{spreads.length === 0 ? '…' : `${spreadIndex + 1} / ${spreads.length}`}</strong>
            <span>
              {loadDenied
                ? retryReadout
                : !entries
                  ? loadFailed
                    ? retryReadout
                    : 'Loading volume'
                  : right
                    ? `Problems ${firstProblemNumber}–${firstProblemNumber + 1}`
                    : `Problem ${firstProblemNumber}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={spreads.length === 0 || spreadIndex === lastSpread}
            aria-label="Next scene spread"
          >
            Next <ChevronRight aria-hidden="true" />
          </button>
        </footer>
      </BookSpreadShell>
    </div>
  );
}
