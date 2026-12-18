import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import type { IdeaNote } from './ideaBoardDocument';

/** The Studio workspace where a catalog problem is solved. */
export function problemStudioUrl(problemId: string): string {
  return buildWorkspaceEntryUrl({ itemId: problemId, mode: 'learn' });
}

/**
 * The Studio with the problem's replay dialog open (`?anim=`), on a given
 * replay variant (`&animv=`) when it is not the default one.
 */
export function problemReplayUrl(problemId: string, animationId?: string | null): string {
  const url = new URL(problemStudioUrl(problemId), 'http://local');
  url.searchParams.set('anim', problemId);
  if (animationId && animationId !== problemId) url.searchParams.set('animv', animationId);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `roomsStudio` false (the `rooms_studio` flag off) drops the palace-room link into the studio. */
export function ideaNoteUrl(note: IdeaNote, roomsStudio = true): string | null {
  if (!note.referenceId) return null;
  if (note.kind === 'problem') return problemStudioUrl(note.referenceId);
  if (note.kind === 'animation') {
    const animation = typeof note.meta.animation === 'string' ? note.meta.animation : null;
    return problemReplayUrl(note.referenceId, animation);
  }
  if (note.kind === 'room' && note.palaceId && roomsStudio) {
    const params = new URLSearchParams({ chamber: note.referenceId });
    return `/learn/memory/worlds/${encodeURIComponent(note.palaceId)}?${params}`;
  }
  return null;
}

/** This page with `?card=<id>`: opening it selects the card and brings it into view. */
export function boardCardUrl(id: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('card', id);
  return url.toString();
}
