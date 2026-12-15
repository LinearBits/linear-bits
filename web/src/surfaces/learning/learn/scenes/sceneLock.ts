import { tokenCount } from '@/surfaces/learning/learn/premium/unlockOutcome';
import type { SceneBookEntry, SceneSample } from './sceneBookTypes';

function leftoverCannotCover(
  balance: number | null | undefined,
  cost: number | null | undefined,
): balance is number {
  return typeof balance === 'number' && balance > 0 && typeof cost === 'number' && cost > balance;
}

/**
 * Which plates this reader actually has, and which one to open on.
 *
 * Four surfaces render Scene Book plates — the studio gallery, the Scene Book
 * spread, the recall dialog and the mobile deck — and every one of them
 * defaults to `samples[0]`. Once the service started withholding plates past a
 * reader's allowance that default was wrong in the one case that matters: a
 * remembered scene choice pointing at a plate the reader can no longer read
 * would open the surface on a grey box, and `samples[0]` is itself locked for a
 * visitor who has no allowance at all.
 *
 * These helpers are the shared answer so the four surfaces cannot drift.
 */

/** The plate overlay once the allowance cannot cover the problem. */
export function spentSceneFrameLabel(
  planLabel: string,
  cost: number | null | undefined,
  balance?: number | null,
): string {
  if (leftoverCannotCover(balance, cost)) {
    return `${tokenCount(balance)} left cannot cover it — unlock with ${planLabel}`;
  }
  if (typeof cost === 'number' && cost > 1) {
    return `${cost} tokens open this problem — unlock with ${planLabel}`;
  }
  return `Unlock with ${planLabel}`;
}

/**
 * The accessible name of a locked plate. A price above one token is the
 * server's; the published "unlock it" line stays when the wallet still
 * prices the problem at one, or has not priced it yet.
 */
export function lockedSceneChoiceLabel(
  title: string,
  cost: number | null | undefined,
  balance?: number | null,
): string {
  if (leftoverCannotCover(balance, cost) && typeof cost === 'number') {
    return `${title} is locked — ${tokenCount(balance)} left cannot cover it. ${cost} tokens open this problem and its scene`;
  }
  if (typeof cost === 'number' && cost > 1) {
    return `${title} is locked — ${cost} tokens open this problem and its scene`;
  }
  return `${title} is locked — unlock it to choose this scene`;
}

/** True when the service withheld this plate's prose and artwork. */
export function sceneLocked(sample: SceneSample | undefined): boolean {
  return sample?.locked === true;
}

/** The plates this reader can actually read. Empty for a visitor. */
export function readableScenes(entry: SceneBookEntry): readonly SceneSample[] {
  return entry.samples.filter((sample) => !sceneLocked(sample));
}

/**
 * The plate a surface should open on: the reader's remembered choice when they
 * can still read it, else the first readable plate.
 *
 * Falls back to `samples[0]` when no plate is readable. An entry whose selected
 * illustrations were all removed has no opening scene.
 */
export function openingScene(entry: SceneBookEntry, chosenId?: string): SceneSample | undefined {
  const chosen = chosenId
    ? entry.samples.find((sample) => sample.id === chosenId && !sceneLocked(sample))
    : undefined;
  return chosen ?? entry.samples.find((sample) => !sceneLocked(sample)) ?? entry.samples[0];
}
