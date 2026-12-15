/**
 * Writes the published depth rooms (author-beast, design, arrays, dynamic
 * programming and practice depth rooms, their second solutions, and the
 * standalone solutions) to the backend's embedded `depth_rooms.json`, served by
 * the entitlement-checked `GET /api/learn/depth-rooms/{itemId}`. A production
 * bundle never carries them.
 *
 * It first indexes the v3.1 room specs in linear-memory-language-oss into
 * `localDepthRoomSpecs.generated.ts`: each served room carries its spec's
 * causal-inference chain and publication state. The export fails when a served
 * room has no spec, when a v3.1 card lacks its chain, or when a room whose spec
 * is not `published` would be served as verified.
 *
 * The rooms are built exactly as a production build would build them (the npm
 * scripts run vite-node with NODE_ENV=production and `--mode production`), so
 * drafts and unreviewed plates stay out.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { DepthRoomCard } from '../../src/surfaces/learning/learn/memory-room/depthRoomScene';
import {
  memoryLanguagePath,
  requireMemoryLanguage,
  skipWithoutMemoryLanguage,
} from '../lib/memoryLanguage.mjs';
import {
  DEPTH_ROOM_SPEC_INDEX_PATH,
  buildDepthRoomSpecIndex,
  checkServedDepthRooms,
  renderDepthRoomSpecIndex,
} from './depthRoomSpecIndex.mts';
import { readMemoryRoomSpecDir } from './memoryRoomSpecSources.mts';

if (import.meta.env.DEV || import.meta.env.MODE !== 'production')
  throw new Error(
    'export-depth-rooms builds rooms as production does: run it through npm run export-depth-rooms',
  );

const check = process.argv.includes('--check');
const stale: string[] = [];

// A detached checkout cannot re-read the specs; the committed index stands in.
if (!check || !skipWithoutMemoryLanguage('check-depth-rooms (spec index)')) {
  requireMemoryLanguage('export-depth-rooms');
  const index = buildDepthRoomSpecIndex(
    readMemoryRoomSpecDir(memoryLanguagePath('docs/memory-room-specs')),
  );
  const rendered = await renderDepthRoomSpecIndex(index);
  if (!check) writeFileSync(DEPTH_ROOM_SPEC_INDEX_PATH, rendered);
  else if (
    !existsSync(DEPTH_ROOM_SPEC_INDEX_PATH) ||
    readFileSync(DEPTH_ROOM_SPEC_INDEX_PATH, 'utf8') !== rendered
  )
    stale.push('localDepthRoomSpecs.generated.ts');
}

// Imported after the index is written, so the rooms carry the fresh specs.
const { depthRoomLookup, depthRoomLookupItemIds } =
  await import('../../src/surfaces/learning/learn/memory-room/localDepthRoomLookup');

// A served room leaves its painting URL to the client (deployment config) and
// its name to the door that opens it, so alias ids share one entry.
function served(card: DepthRoomCard | null, itemId: string) {
  if (!card) return null;
  const { imageUrl: _url, ...rest } = card;
  return { ...rest, name: card.name === itemId ? '' : card.name };
}

const items: Record<string, unknown> = {};
const aliases: Record<string, string> = {};
const byBody = new Map<string, string>();
const cards: DepthRoomCard[] = [];
for (const itemId of depthRoomLookupItemIds()) {
  const lookup = depthRoomLookup(itemId);
  if (!lookup) continue;
  for (const card of [lookup.primary, lookup.second]) if (card) cards.push(card);
  const entry = {
    primary: served(lookup.primary, itemId),
    second: served(lookup.second, itemId),
    solutions: lookup.solutions,
  };
  const body = JSON.stringify(entry);
  const owner = byBody.get(body);
  if (owner) aliases[itemId] = owner;
  else {
    byBody.set(body, itemId);
    items[itemId] = entry;
  }
}

const { problems, published, unreviewed } = checkServedDepthRooms(cards);
if (problems.length)
  throw new Error(`Depth rooms do not match their specs:\n  ${problems.join('\n  ')}`);

const output = `${JSON.stringify({ version: 1, items, aliases }, null, 1)}\n`;
const path = resolve('../backend/internal/domains/learning/learning/depth_rooms.json');
const counts =
  `${Object.keys(items).length} depth room entries, ${Object.keys(aliases).length} aliases; ` +
  `${published} rooms from published specs, ${unreviewed} served unreviewed from test specs`;
if (check) {
  if (!existsSync(path) || readFileSync(path, 'utf8') !== output) stale.push('depth_rooms.json');
  if (stale.length)
    throw new Error(`${stale.join(' and ')} stale; run npm --prefix web run export-depth-rooms`);
  console.log(`Checked ${counts}`);
  process.exit(0);
}
writeFileSync(path, output);
console.log(`Wrote ${counts} (${Math.round(output.length / 1024)} KB)`);
