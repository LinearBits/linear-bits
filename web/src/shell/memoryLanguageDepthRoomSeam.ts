export { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
export { DEPTH_ROOMS, usePremiumFeature } from '@/surfaces/learning/learn/premium/premiumFeatures';

export async function publishedDepthRoomIds(): Promise<ReadonlySet<string>> {
  const { PUBLISHED_DEPTH_ROOM_SUMMARY_SOURCES } =
    await import('@/surfaces/learning/learn/memory-room/depthRoomSummaries.generated');
  return new Set(PUBLISHED_DEPTH_ROOM_SUMMARY_SOURCES.map((row) => row.itemId));
}
