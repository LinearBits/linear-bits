/**
 * A live show in a room: the presenter writes where the show is (which
 * slide, what the camera frames) into the board's document, and everyone
 * else's board follows along — each screen fits the same world rect to its
 * own size, so a phone and a projector both see the whole slide. The record
 * is cleared when the show ends; one whose presenter has left the room is
 * ignored, so a closed tab cannot pin the audience.
 *
 * Speaker notes never go in here.
 */
import type * as Y from 'yjs';
import { UNTRACKED_ORIGIN } from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';

const LIVE_MAP_NAME = 'idea-board-present-v1';

export interface PresentLive {
  /** The presenter's room id and name. */
  by: string;
  name: string;
  /** One id per show, so "stop following" lasts until the next show. */
  show: string;
  slideId: string;
  index: number;
  total: number;
  title: string;
  eyebrow: string;
  /**
   * The world rect the presenter's camera frames now; null on a hidden slide
   * before any shared one was shown (followers keep their own camera).
   */
  frame: Rect | null;
  /** The spotlight, when the slide has one. */
  spot: Rect | null;
  /** The presenter zoomed into a card on the slide. */
  zoomed: boolean;
  blank: boolean;
  /** The board page the show is on (none: an older presenter; follow without turning). */
  page?: string;
}

const liveMap = (doc: Y.Doc) => doc.getMap<unknown>(LIVE_MAP_NAME);

const PAGE_ID_MAX = 64;

// Finite, or one bad record (NaN, Infinity) sends every follower's camera nowhere.
const isRect = (value: unknown): value is Rect =>
  !!value &&
  typeof value === 'object' &&
  ['x', 'y', 'width', 'height'].every((key) =>
    Number.isFinite((value as Record<string, unknown>)[key]),
  ) &&
  (value as Rect).width >= 0 &&
  (value as Rect).height >= 0;

export function readLive(doc: Y.Doc | null): PresentLive | null {
  if (!doc) return null;
  const value = liveMap(doc).get('live');
  if (!value || typeof value !== 'object') return null;
  const live = value as Partial<PresentLive>;
  if (
    typeof live.by !== 'string' ||
    typeof live.show !== 'string' ||
    typeof live.slideId !== 'string' ||
    !(live.frame === null || isRect(live.frame))
  )
    return null;
  const page =
    typeof live.page === 'string' && live.page && live.page.length <= PAGE_ID_MAX
      ? live.page
      : undefined;
  return {
    by: live.by,
    name: typeof live.name === 'string' ? live.name : 'Presenter',
    show: live.show,
    slideId: live.slideId,
    index: typeof live.index === 'number' ? live.index : 0,
    total: typeof live.total === 'number' ? live.total : 1,
    title: typeof live.title === 'string' ? live.title : '',
    eyebrow: typeof live.eyebrow === 'string' ? live.eyebrow : '',
    frame: live.frame ?? null,
    spot: isRect(live.spot) ? live.spot : null,
    zoomed: live.zoomed === true,
    blank: live.blank === true,
    ...(page ? { page } : {}),
  };
}

const same = (a: PresentLive | null, b: PresentLive | null) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Publish the show's state (or clear it); a no-op when nothing changed. */
export function writeLive(doc: Y.Doc, live: PresentLive | null): void {
  if (same(readLive(doc), live)) return;
  doc.transact(() => {
    if (live) {
      const { page, ...rest } = live;
      liveMap(doc).set('live', page ? { ...rest, page } : rest);
    } else liveMap(doc).delete('live');
  }, UNTRACKED_ORIGIN);
}

/** Clear the record only when it is this presenter's (never someone else's show). */
export function clearOwnLive(doc: Y.Doc, by: string): void {
  if (readLive(doc)?.by === by) writeLive(doc, null);
}

export function observeLive(doc: Y.Doc, onChange: () => void): () => void {
  const map = liveMap(doc);
  map.observe(onChange);
  return () => map.unobserve(onChange);
}

/**
 * Who in the room may run a show the others follow: the host, and guests only
 * while they may edit the board. A guest locked out or turned to Comment
 * mid-show cannot clear their record (and stops writing it), so a roster that
 * still counted them pinned the whole room to the last slide they sent.
 */
export function presenterIds(
  players: readonly { id: string; role?: string | null | undefined }[],
  guestsMayPresent: boolean,
): string[] {
  return players
    .filter((player) => player.role === 'host' || guestsMayPresent)
    .map((player) => player.id);
}

export type AudienceMode = 'none' | 'follow' | 'free';

/**
 * What this screen does about a show: nothing (no show, our own show, or a
 * presenter who is not in the room), follow it, or sit it out after
 * "Stop following".
 */
export function audienceMode({
  live,
  selfId,
  roster,
  presenting,
  optedOut,
}: {
  live: PresentLive | null;
  selfId: string;
  /** Ids of the people in the room. */
  roster: ReadonlySet<string>;
  /** This screen runs its own show. */
  presenting: boolean;
  /** The show id this screen stopped following. */
  optedOut: string | null;
}): AudienceMode {
  if (!live || presenting || !selfId || live.by === selfId || !roster.has(live.by)) return 'none';
  return optedOut === live.show ? 'free' : 'follow';
}
