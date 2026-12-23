import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { CatalogLockReason } from '@/content/catalogLock';
import type { Item } from '@/content/types';
import { useDojoProgressSync } from '@/hooks/useDojoProgressSync';
import { countLabel } from '@/lib/utils/plural';
import { requestCloseMemoryRoom } from '@/lib/navigation/memoryRoomRequest';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  openProblemArcadeDojo,
  type ProblemArcadeLaunch as ProblemDojoLaunch,
} from '@/store/dojo/openProblemArcadeDojo';
import { problemHandsOnGame } from '@/store/dojo/problemHandsOnGame';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  tokenCount,
  useUnlockOffer,
  type UnlockOffer,
  type UnlockTarget,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useUnlockPrompt } from '@/surfaces/learning/learn/premium/unlockPrompt';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  TOKEN_ACTION_DOJO_SESSION,
  TOKEN_TARGET_DOJO,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useDojoDialogSelector } from '@/store/dojo/dojoDialogStore';
import {
  dojoCompletedCount,
  getDojoProgressStore,
  type DojoProgress,
  type DojoProgressStore,
} from '@/store/dojo/dojoProgress';

/** The problem's hands-on game: its own arcade instance, or its Flow Forge drill. */
export interface ProblemGameDojoApi {
  hasGame: boolean;
  canPlay: boolean;
  kind: 'arcade' | 'forge' | null;
  locked: boolean;
  lockedHint: string;
  gameId: string | null;
  completedLevels: number;
  totalLevels: number;
  badge: string;
  aced: boolean;
  open: boolean;
  openGame: () => boolean;
}

/** What a problem's dojo chips read: the per-problem Recall Dojo is retired. */
export interface ProblemRecallDojoApi {
  /** The problem's keyboard game. */
  game: ProblemGameDojoApi;
}

const UNAVAILABLE_GAME_DOJO: ProblemGameDojoApi = {
  hasGame: false,
  canPlay: false,
  kind: null,
  locked: false,
  lockedHint: '',
  gameId: null,
  completedLevels: 0,
  totalLevels: 0,
  badge: '',
  aced: false,
  open: false,
  openGame: () => false,
};

const NO_LEVELS: readonly string[] = [];
const NO_PROGRESS: DojoProgress = { levels: {} };
const noopUnsubscribe = () => {};

/** A store's live progress, or nothing (and no subscription) without a store. */
function useOptionalDojoProgress(store: DojoProgressStore | null): DojoProgress {
  const subscribe = useCallback(
    (listener: () => void) => (store ? store.subscribe(listener) : noopUnsubscribe),
    [store],
  );
  const read = useCallback(() => (store ? store.read() : NO_PROGRESS), [store]);
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * Whether the dialog is showing this game. A selector, not the whole dialog
 * state: every level change inside an open game emits a new state object, and
 * launch chips behind the scrim (a library page has ~50) must not re-render.
 */
function useDojoGameOpen(gameId: string | null): boolean {
  return useDojoDialogSelector(
    (dialog) => dialog.open && dialog.mode === 'game' && dialog.gameId === gameId,
  );
}

/**
 * What a locked dojo chip says, in the order the product offers it.
 *
 * The chip must name the price the DOJO GATE will actually charge — a session
 * is its own `dojo_session` purchase, keyed by game id, and is not part of the
 * problem's unlock. Saying "part of Pro" here sold a subscription to a learner
 * whose allowance already covered the session waiting behind the click.
 */
function dojoLockedHint(
  noun: string,
  ask: UnlockOffer['ask'],
  offer: UnlockOffer,
  planLabel: string,
  planUnread: boolean,
  planStillUnread: boolean,
): string {
  if (ask === 'sign-in') return `Sign in free to open this ${noun}`;
  if (planStillUnread) return `Checking your plan before this ${noun} opens`;
  if (offer.walletPending) return `Checking your tokens before this ${noun} opens`;
  if (planUnread) return `We could not confirm your plan before this ${noun} opens`;
  if (offer.signedIn && !offer.walletKnown) return `This ${noun} is waiting on your token balance`;
  if (ask === 'token' && offer.cost !== null) {
    return `Opens this ${noun} for ${tokenCount(offer.cost)} — ${offer.balance} left`;
  }
  // Tokens are retired (migration 270), so the plan ask names no balance or
  // allowance.
  return `${planLabel} opens this ${noun}`;
}

export const ProblemRecallDojoContext = createContext<ProblemRecallDojoApi | null>(null);
/**
 * Item id of an enclosing shared Recall Dojo provider: providers below for the
 * same problem read its api instead of opening their own stores and gates.
 */
export const SharedRecallDojoItemContext = createContext<string | null>(null);

const UNAVAILABLE_RECALL_DOJO: ProblemRecallDojoApi = { game: UNAVAILABLE_GAME_DOJO };

type DojoLaunchItem = Pick<Item, 'id' | 'pluginId' | 'title' | 'difficulty'>;

/** Inputs the dojo launcher reads, subscribed once per host. */
interface DojoLaunchShared {
  itemId: string;
  dojoEnabled: boolean;
  launch: ProblemDojoLaunch;
  accessState: ReturnType<typeof useCatalogItemAccess>['state'];
  lockReason: CatalogLockReason | null;
  proOnly: boolean;
  planLabel: string;
  promptLockedAccess: ReturnType<typeof useLockedAccessPrompt>['promptLockedAccess'];
  reloadWallet: ReturnType<typeof useLockedAccessPrompt>['reloadWallet'];
  billingUnread: boolean;
  planStillUnread: boolean;
  recheckPlan: () => void;
}

function useDojoLaunchShared(item: DojoLaunchItem): DojoLaunchShared {
  const dojoEnabled = useFeatureFlag('dojo');
  const access = useCatalogItemAccess(item.id);
  const launch = useMemo<ProblemDojoLaunch>(
    () => ({
      pluginId: item.pluginId,
      title: item.title,
      difficulty: item.difficulty,
    }),
    [item.difficulty, item.pluginId, item.title],
  );
  const { planLabel } = useUnlockPrompt();
  const { promptLockedAccess, reloadWallet } = useLockedAccessPrompt();
  const entitlements = useOptionalEntitlements();
  const recheckPlan = useCallback(() => {
    void entitlements?.refresh?.();
  }, [entitlements]);
  return {
    itemId: item.id,
    dojoEnabled,
    launch,
    accessState: access.state,
    lockReason: access.state === 'locked' ? access.reason : null,
    proOnly: access.state === 'locked' && access.proOnly === true,
    planLabel,
    promptLockedAccess,
    reloadWallet,
    billingUnread: entitlements?.meError === true,
    planStillUnread: planPayloadUnread(entitlements),
    recheckPlan,
  };
}

/**
 * The session gate one dojo chip sits behind. The gate prices the SESSION, keyed
 * by game id — the same key `useDojoTokenGate` reads — so the chip and the gate
 * cannot disagree. A locked chip still answers its click: with the standard
 * access dialog, not a dead disabled control. The ask comes from the session
 * offer, so a learner whose allowance covers the dojo buys it instead of being
 * sold a subscription, and the dojo opens straight through the spend.
 */
function useDojoSessionGate(
  shared: DojoLaunchShared,
  gameId: string | null,
  feature: string,
  source: string,
  locked: boolean,
  canOpen: boolean,
  openDojo: (launch: ProblemDojoLaunch) => boolean,
): { lockedHint: string; open: () => boolean } {
  const { itemId, launch, lockReason, proOnly, planLabel } = shared;
  const { promptLockedAccess, reloadWallet, billingUnread, planStillUnread, recheckPlan } = shared;
  // Memoized so `offer.target` keeps its identity: `open` depends on it, and a
  // fresh literal each render re-minted the whole context value.
  const target = useMemo<UnlockTarget | null>(
    () =>
      gameId && !proOnly
        ? { action: TOKEN_ACTION_DOJO_SESSION, targetKind: TOKEN_TARGET_DOJO, targetId: gameId }
        : null,
    [gameId, proOnly],
  );
  const offer = useUnlockOffer(target);
  const { signedIn, walletKnown, walletPending } = offer;
  const ask = proOnly ? 'plan' : offer.ask;
  const unlockTarget = offer.target;
  const planUnread = billingUnread && signedIn;
  const planWaiting = planStillUnread && signedIn;
  const lockedHint = dojoLockedHint(feature, ask, offer, planLabel, planUnread, planWaiting);
  const open = useCallback(() => {
    if (locked && lockReason) {
      if (planWaiting || walletPending) return false;
      if (planUnread) {
        recheckPlan();
        return false;
      }
      if (signedIn && walletKnown === false) {
        void reloadWallet();
        return false;
      }
      if (ask === 'plan' && signedIn && !walletKnown) return false;
      promptLockedAccess({
        reason: ask,
        feature,
        source,
        ...(ask === 'token' && unlockTarget
          ? {
              token: unlockTarget,
              onUnlocked: () => {
                requestCloseMemoryRoom(itemId);
                openDojo(launch);
              },
            }
          : {}),
      });
      return false;
    }
    if (!canOpen) return false;
    requestCloseMemoryRoom(itemId);
    return openDojo(launch);
  }, [
    ask,
    canOpen,
    feature,
    itemId,
    launch,
    lockReason,
    locked,
    openDojo,
    planUnread,
    planWaiting,
    promptLockedAccess,
    recheckPlan,
    reloadWallet,
    signedIn,
    source,
    unlockTarget,
    walletKnown,
    walletPending,
  ]);
  return { lockedHint, open };
}

// The problem's hands-on keyboard arcade game.
function useGameDojoFor(shared: DojoLaunchShared, knownCompleted?: number): ProblemGameDojoApi {
  const runtime = useAppRuntime();
  const { dojoEnabled, launch, accessState } = shared;
  const handsOn = useMemo(() => problemHandsOnGame(launch), [launch]);
  const arcade = handsOn?.kind === 'arcade';
  const playGameId = arcade ? handsOn.gameId : null;
  // A host that already tracks progress for many rows passes the count in, so
  // each row does not open (and subscribe to) a store of its own.
  const tracksProgress = knownCompleted === undefined;
  const gameStore = useMemo(
    () =>
      tracksProgress
        ? getDojoProgressStore(playGameId ?? 'problem-arcade:unavailable', runtime)
        : null,
    [playGameId, runtime, tracksProgress],
  );
  const gameProgress = useOptionalDojoProgress(gameStore);
  const gameLevelIds = arcade ? handsOn.levelIds : NO_LEVELS;
  const gameCompleted = knownCompleted ?? dojoCompletedCount(gameLevelIds, gameProgress);
  const gameOpen = useDojoGameOpen(playGameId);
  const hasGame = dojoEnabled && playGameId !== null;
  const canPlay = hasGame && accessState === 'open';
  const gameLocked = hasGame && accessState === 'locked';
  const openArcadeDojo = useCallback(
    (launchArg: ProblemDojoLaunch) => openProblemArcadeDojo(launchArg, runtime),
    [runtime],
  );
  const { lockedHint: gameLockedHint, open: openGame } = useDojoSessionGate(
    shared,
    playGameId,
    'Game Dojo',
    'locked-game-dojo',
    gameLocked,
    canPlay,
    openArcadeDojo,
  );
  return useMemo<ProblemGameDojoApi>(
    () => ({
      hasGame,
      canPlay,
      kind: handsOn?.kind ?? null,
      locked: gameLocked,
      lockedHint: gameLockedHint,
      gameId: playGameId,
      completedLevels: gameCompleted,
      totalLevels: gameLevelIds.length,
      badge:
        gameCompleted > 0
          ? `${gameCompleted}/${gameLevelIds.length}`
          : countLabel(gameLevelIds.length, 'level'),
      aced: gameLevelIds.length > 0 && gameCompleted === gameLevelIds.length,
      open: gameOpen,
      openGame,
    }),
    [
      canPlay,
      gameCompleted,
      gameLevelIds.length,
      gameLocked,
      gameLockedHint,
      gameOpen,
      handsOn?.kind,
      hasGame,
      openGame,
      playGameId,
    ],
  );
}

/**
 * Game Dojo launch api alone. A list host that already knows the game's
 * cleared-level count passes it as `completedLevels`, and the row then opens no
 * progress store at all.
 */
export function useProblemGameDojoLaunch(
  item: DojoLaunchItem,
  completedLevels?: number,
): ProblemGameDojoApi {
  return useGameDojoFor(useDojoLaunchShared(item), completedLevels);
}

/**
 * The context-shaped launch api. Its value is returned straight into a context
 * Provider, so it keeps its identity until the game api itself changes.
 */
export function useProblemGameOnlyDojoLaunch(item: DojoLaunchItem): ProblemRecallDojoApi {
  // The chips read local stores: pull the account's synced levels into them.
  useDojoProgressSync();
  const game = useProblemGameDojoLaunch(item);
  return useMemo(() => ({ game }), [game]);
}

/**
 * List-row helper for table hosts that already read game progress once via
 * `useLibraryGameProgress()` — avoids mounting per-row progress stores and sync hooks.
 */
export function useListRowGameDojoApi(
  item: DojoLaunchItem,
  completedLevels: number,
): ProblemRecallDojoApi {
  const game = useProblemGameDojoLaunch(item, completedLevels);
  return useMemo(() => ({ game }), [game]);
}

export function useProblemRecallDojo(): ProblemRecallDojoApi {
  return useContext(ProblemRecallDojoContext) ?? UNAVAILABLE_RECALL_DOJO;
}
