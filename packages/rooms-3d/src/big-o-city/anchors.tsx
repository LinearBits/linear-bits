import { lazy, type ComponentType } from 'react';
import type { AnchorProps } from '../shared/types';

type Anchor = ComponentType<AnchorProps>;

export const BIG_O_CITY_ANCHORS: Readonly<Record<string, Anchor>> = {
  'city-kids-pd': lazy(() =>
    import('./city-kids-pd/kidsPd').then((module) => ({ default: module.KidsPdAnchor })),
  ),
  'city-array-avenue': lazy(() =>
    import('./city-array-avenue/arrayAvenue').then((module) => ({
      default: module.ArrayAvenueAnchor,
    })),
  ),
  'city-hash-market': lazy(() =>
    import('./city-hash-market/hashMarket').then((module) => ({
      default: module.HashMarketAnchor,
    })),
  ),
  'city-donut-diner': lazy(() =>
    import('./city-donut-diner/donutDiner').then((module) => ({
      default: module.DonutDinerAnchor,
    })),
  ),
  'city-binary-library': lazy(() =>
    import('./city-binary-library/binaryLibrary').then((module) => ({
      default: module.BinaryLibraryAnchor,
    })),
  ),
  'city-bit-switchyard': lazy(() =>
    import('./city-bit-switchyard/bitSwitchyard').then((module) => ({
      default: module.BitSwitchyardAnchor,
    })),
  ),
  'city-queue-boulevard': lazy(() =>
    import('./city-queue-boulevard/queueBoulevard').then((module) => ({
      default: module.QueueBoulevardAnchor,
    })),
  ),
  'city-union-station': lazy(() =>
    import('./city-union-station/unionStation').then((module) => ({
      default: module.UnionStationAnchor,
    })),
  ),
  'city-monorail-loop': lazy(() =>
    import('./city-monorail-loop/monorailLoop').then((module) => ({
      default: module.MonorailLoopAnchor,
    })),
  ),
  'city-link-depot': lazy(() =>
    import('./city-link-depot/linkDepot').then((module) => ({ default: module.LinkDepotAnchor })),
  ),
  'city-heap-junkyard': lazy(() =>
    import('./city-heap-junkyard/heapJunkyard').then((module) => ({
      default: module.HeapJunkyardAnchor,
    })),
  ),
  'city-gadget-loft': lazy(() =>
    import('./city-gadget-loft/gadgetLoft').then((module) => ({
      default: module.GadgetLoftAnchor,
    })),
  ),
  'city-badger-shaft': lazy(() =>
    import('./city-badger-shaft/badgerShaft').then((module) => ({
      default: module.BadgerShaftAnchor,
    })),
  ),
  'city-quest-dig': lazy(() =>
    import('./city-quest-dig/questDig').then((module) => ({ default: module.QuestDigAnchor })),
  ),
  'city-clock-tower': lazy(() =>
    import('./city-clock-tower/clockTower').then((module) => ({
      default: module.ClockTowerAnchor,
    })),
  ),
  'city-the-core': lazy(() =>
    import('./city-the-core/theCore').then((module) => ({ default: module.TheCoreAnchor })),
  ),
};

export function bigOCityAnchorForRoom(palaceId: string, roomId: string): Anchor | undefined {
  if (palaceId !== 'big-o-city') return undefined;
  return Object.hasOwn(BIG_O_CITY_ANCHORS, roomId) ? BIG_O_CITY_ANCHORS[roomId] : undefined;
}
