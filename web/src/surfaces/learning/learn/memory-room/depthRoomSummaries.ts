import { depthRoomAsset } from './depthRoomAsset';

type DepthRoomCollection =
  | 'author-beast'
  | 'design'
  | 'arrays'
  | 'dynamic-programming'
  | 'practice';

/** A depth room's card on the memory-room walk. */
export type LocalAuthorBeastRoomSummary = Readonly<{
  itemId: string;
  canonicalName?: string;
  imageUrl: string;
  collection: DepthRoomCollection;
  domain?: string;
  cue?: string;
}>;

/**
 * A published depth room's card before its painting URL is resolved: no turn,
 * code, facts or probes. These rows are all a production bundle carries of the
 * depth rooms (`depthRoomSummaries.generated.ts`); the rooms themselves come
 * from the entitlement-checked API. `imagePath` resolves at runtime because the
 * catalog base URL is deployment config.
 */
export type DepthRoomSummarySource = Readonly<{
  itemId: string;
  canonicalName?: string;
  imagePath: string;
  collection: DepthRoomCollection;
  domain?: string;
}>;

export function resolveDepthRoomSummary({
  imagePath,
  ...card
}: DepthRoomSummarySource): LocalAuthorBeastRoomSummary {
  return { ...card, imageUrl: depthRoomAsset(imagePath).imageUrl };
}
