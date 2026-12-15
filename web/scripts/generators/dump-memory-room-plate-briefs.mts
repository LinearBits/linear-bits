/**
 * Step one of re-measuring memory-room dots.
 *
 * Dumps every published plate with the cue list the decoder draws on it —
 * cue id, the label the panel shows, and the sentence describing what was
 * painted — so someone (or something) can open the picture and read off where
 * each cue actually is. The coordinates that come back live in
 * `src/content/memoryRoomPlatePlacements.json`, keyed by the same immutable
 * asset key this dump carries, and are applied by
 * `shell/learn/memory-room/decoder/platePlacements.ts`.
 *
 *   npx vite-node scripts/generators/dump-memory-room-plate-briefs.mts -- rooms.json
 *
 * The `x`/`y` on each cue here are the grammar's zones (§9) — what the dots
 * fall back to when a plate has no measurement. They are in the dump so a
 * measurement can be compared against the guess it replaces.
 */
import { writeFileSync } from 'node:fs';
import { GENERATED_PROBLEM_MEMORY_ROOMS } from '@/content/_generated/problemMemoryRoomIndex';
import { loadMemoryRoomSpec, memoryRoomSpecSummary } from '@/content/memoryRoomSpecs';
import { rawProblemMemoryRooms } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import { memoryRoomSceneSpecFromRoomSpec } from '@/surfaces/learning/learn/memory-room/decoder/specDecode';

/** Only the fields this script's own summary line reads are named. */
type PlateBrief = { itemId: string; [field: string]: unknown };
const out: PlateBrief[] = [];
const seenAsset = new Set<string>();

for (const itemId of Object.keys(GENERATED_PROBLEM_MEMORY_ROOMS)) {
  const summary = memoryRoomSpecSummary(itemId);
  if (!summary) continue;
  const spec = await loadMemoryRoomSpec(itemId);
  if (!spec) continue;
  const rooms = rawProblemMemoryRooms(itemId, itemId);
  for (const room of rooms) {
    const scene = memoryRoomSceneSpecFromRoomSpec(spec, {
      key: `${itemId}:${room.id}`,
      assetPath: room.imageLogicalPath,
      assetKey: room.imageAssetKey,
      title: itemId,
      roomName: room.name,
      kindLabel: room.kind,
      encoding: spec.turn,
      imageWidth: room.imageWidth,
      imageHeight: room.imageHeight,
    });
    out.push({
      itemId,
      roomId: room.id,
      assetKey: room.imageAssetKey,
      logicalPath: room.imageLogicalPath,
      imageUrl: room.imageUrl,
      width: room.imageWidth,
      height: room.imageHeight,
      title: itemId,
      setting: spec.setting,
      settingLine: spec.settingLine,
      hotspots: scene.hotspots.map((h) => ({
        id: h.id,
        label: h.label,
        detail: h.detail,
        x: h.x,
        y: h.y,
      })),
    });
    seenAsset.add(room.imageAssetKey);
  }
}

writeFileSync(process.argv[2] ?? 'rooms.json', JSON.stringify(out, null, 1));
console.log(
  'rooms:',
  out.length,
  'unique assets:',
  seenAsset.size,
  'problems:',
  new Set(out.map((room) => room.itemId)).size,
);
