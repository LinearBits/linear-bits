import type { PeerPresence, PeerSelection } from './collabTypes';

export const MAX_PINGS = 24;
export const MAX_DRAGS = 32;

export const isSafeDragKey = (key: string): boolean =>
  key.length > 0 &&
  key.length <= 128 &&
  key !== '__proto__' &&
  key !== 'constructor' &&
  key !== 'prototype';

/** A presence update; `undefined` on an optional field clears it. */
export type PresencePatch = { [K in keyof PeerPresence]?: PeerPresence[K] | undefined };

export function patchPeer(
  prev: PeerPresence | undefined,
  id: string,
  name: string,
  color: string,
  patch: PresencePatch,
): PeerPresence {
  const base: PeerPresence = {
    id,
    name,
    color,
    selection: prev?.selection ?? [],
    drags: prev?.drags ?? {},
    lastSeen: Date.now(),
  };
  if (prev?.cursor) base.cursor = prev.cursor;
  if (prev?.viewport) base.viewport = prev.viewport;
  if (prev?.chat) base.chat = prev.chat;
  if (prev?.editing) base.editing = prev.editing;
  if (prev?.summoning) base.summoning = prev.summoning;
  if (prev?.laser) base.laser = prev.laser;
  if (prev?.connecting) base.connecting = prev.connecting;
  if (prev?.location) base.location = prev.location;
  // Patches only ever carry the optional fields, so the required ones stay set.
  const next = { ...base, ...patch, lastSeen: Date.now() } as PeerPresence;
  for (const key of [
    'cursor',
    'viewport',
    'chat',
    'editing',
    'summoning',
    'laser',
    'connecting',
    'location',
  ] as const) {
    if (key in patch && patch[key] === undefined) delete next[key];
  }
  return next;
}

export function samePeerSelections(prev: PeerSelection[], peers: PeerPresence[]): boolean {
  if (prev.length !== peers.length) return false;
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i];
    const s = prev[i];
    if (!p || !s || s.id !== p.id || s.name !== p.name || s.color !== p.color) return false;
    if (s.selection.length !== p.selection.length) return false;
    for (let j = 0; j < p.selection.length; j++) {
      if (s.selection[j] !== p.selection[j]) return false;
    }
  }
  return true;
}
