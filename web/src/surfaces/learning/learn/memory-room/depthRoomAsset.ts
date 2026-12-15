import {
  catalogAssetUrl,
  catalogEntry,
  localMemoryRoomOverrideUrl,
} from '@linearbits/shared/assets/catalog';

const SOURCE_PREFIX = '/assets/memory-scene-previews/';

export function depthRoomAsset(imagePath: string) {
  if (
    !imagePath.startsWith(SOURCE_PREFIX) ||
    !/^[a-z0-9][a-z0-9.-]*\.png$/.test(imagePath.slice(SOURCE_PREFIX.length))
  ) {
    throw new Error(`Invalid depth room image path: ${imagePath}`);
  }
  const logicalPath = `memory-room-previews/${imagePath.slice(SOURCE_PREFIX.length)}`;
  const entry = catalogEntry(logicalPath);
  const catalogUrl = catalogAssetUrl(logicalPath);
  if (!entry || !catalogUrl) throw new Error(`Unpublished depth room image: ${logicalPath}`);
  return {
    logicalPath,
    assetKey: entry.key,
    imageUrl: import.meta.env.DEV
      ? (localMemoryRoomOverrideUrl(logicalPath) ?? imagePath)
      : catalogUrl,
    imageWidth: entry.width,
    imageHeight: entry.height,
  };
}
