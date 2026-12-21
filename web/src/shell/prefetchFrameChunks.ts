import { memoizedImport } from './memoizedImport';
import { preloadableLazy } from './preloadableLazy';

/**
 * What the app frame mounts around a page: the product header and the hub
 * stage. Only the boot path, `App.tsx` and the slot registry import this; a
 * page or chrome module that did would close an import cycle back into itself.
 */
export const prefetchAppHeader = memoizedImport(() => import('@/shell/chrome/AppHeader'));

export const LearningHubCanvas = preloadableLazy(() =>
  import('@/surfaces/learning/learn/hub/LearningHubCanvas').then((m) => m.LearningHubCanvas),
);
export const prefetchLearningHubCanvas = LearningHubCanvas.preload;
