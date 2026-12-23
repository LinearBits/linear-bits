import { Suspense, lazy, useCallback, useEffect, useMemo, type ComponentType } from 'react';
import { DOJO_GAME_ID_BY_ARCADE_KIND } from '@/content/dojo/dojoRegistry';
import { problemArcadeEngineForPlugin } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import type { ProblemArcadeEngineKind } from '@/content/dojo/problem-arcade/problemArcadeEngines';
import { pluginIdFromProblemArcadeGameId } from '@/content/dojo/problem-arcade/problemArcadeId';
import { buildRuntimeProblemDojoSeed } from '@/content/dojo/problem/buildRuntimeProblemDojoSeed';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useCatalog } from '@/content/catalogLive';
import type { Item } from '@/content/types';
import {
  closeDojo,
  setDojoDialogIdentity,
  useDojoDialogSelector,
} from '@/store/dojo/dojoDialogStore';
import { CatalogItemGate } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { DojoGameStarted } from '@/surfaces/learning/dojo/ui/DojoGameStarted';
import { catalogItemForProblemArcade } from './problemArcadeCatalogAccess';
import { DOJO_GAME_MODULES } from '@/surfaces/learning/dojo/games/dojoGameModules';
import { ArcadeNotice } from './ArcadeNotice';
import { problemArcadeDialogIdentity } from '@/store/dojo/openProblemArcadeDojo';
import type { ProblemArcadeInstanceProps } from './problemArcadeInstance';
import { problemArcadeSpecFromSeed, type ProblemArcadeSpec } from './levels/arcadeSpec';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';

type ArcadeInstance = ComponentType<ProblemArcadeInstanceProps>;

/**
 * A problem's game is the catalog game's own page on generated levels, so the
 * instance map is derived: engine kind → that game → the modules it declares.
 * Still lazy per game, so opening one problem's game never pulls the others.
 */
const ARCADE_INSTANCES: Readonly<Partial<Record<ProblemArcadeEngineKind, ArcadeInstance>>> =
  Object.fromEntries(
    Object.entries(DOJO_GAME_ID_BY_ARCADE_KIND).flatMap(([kind, gameId]) => {
      const instance = DOJO_GAME_MODULES[gameId]?.instance;
      return instance ? [[kind, lazy(instance)]] : [];
    }),
  );

type ArcadeSpecStatus = 'loading' | 'ready' | 'missing' | 'failed';

/**
 * A seed that does not exist is "no game"; a seed that failed to build (a chunk
 * or brief that did not load) is a failure the learner can retry. The seed
 * cache drops a rejected build, so a retry really loads again.
 */
function arcadeSpecQuery(pluginId: string, runtime: AppRuntime) {
  return accountQuery(
    ['learning', 'problem-arcade-spec', pluginId],
    async () => {
      const seed = await buildRuntimeProblemDojoSeed(pluginId, runtime);
      return seed ? problemArcadeSpecFromSeed(seed) : null;
    },
    { staleTime: Infinity },
  );
}

function useArcadeSpec(pluginId: string): {
  spec: ProblemArcadeSpec | null;
  status: ArcadeSpecStatus;
  retry: () => void;
} {
  const runtime = useAppRuntime();
  const read = useAccountQuery(arcadeSpecQuery(pluginId, runtime));
  const { refetch } = read;
  const retry = useCallback(() => void refetch(), [refetch]);
  const status: ArcadeSpecStatus = read.isSuccess
    ? read.data
      ? 'ready'
      : 'missing'
    : read.isError && !read.isFetching
      ? 'failed'
      : 'loading';
  return { spec: read.isSuccess ? read.data : null, status, retry };
}

function LoadedProblemArcadeDojo({
  gameId,
  pluginId,
  kind,
  catalogItem,
}: {
  gameId: string;
  pluginId: string;
  kind: ProblemArcadeEngineKind;
  catalogItem: Item;
}) {
  const runtime = useAppRuntime();
  const dialogIdentity = useDojoDialogSelector((dialog) => dialog.identity);
  const { spec: seedSpec, status, retry } = useArcadeSpec(pluginId);
  const spec = useMemo(
    () =>
      seedSpec && {
        ...seedSpec,
        title: catalogItem.title,
        difficulty: catalogItem.difficulty ?? seedSpec.difficulty,
      },
    [seedSpec, catalogItem.title, catalogItem.difficulty],
  );

  useEffect(() => {
    if (!spec) return;
    const identity = problemArcadeDialogIdentity({
      pluginId: spec.pluginId,
      title: spec.title,
      difficulty: spec.difficulty,
      pattern: spec.pattern,
    });
    if (dialogIdentity?.title === identity.title && dialogIdentity.concept === identity.concept) {
      return;
    }
    setDojoDialogIdentity(identity, runtime);
  }, [dialogIdentity, runtime, spec]);

  if (status === 'missing') return <ArcadeNotice>This problem has no game Dojo yet.</ArcadeNotice>;
  if (status === 'failed') {
    return (
      <div
        className="grid min-h-40 place-items-center gap-2 p-6 text-center text-sm text-ink3"
        role="alert"
      >
        <p>This problem’s game could not load. Check your connection and try again.</p>
        <button
          tabIndex={0}
          type="button"
          onClick={retry}
          className="rounded-lg border border-edge px-3 py-1.5 text-sm text-ink"
        >
          Try again
        </button>
      </div>
    );
  }
  if (!spec) return <ArcadeNotice>Building this problem’s game…</ArcadeNotice>;

  const Instance = ARCADE_INSTANCES[kind];
  if (!Instance) return <ArcadeNotice>This problem has no game Dojo yet.</ArcadeNotice>;
  return (
    <Suspense fallback={<ArcadeNotice>Loading the board…</ArcadeNotice>}>
      <DojoGameStarted gameId={gameId} />
      <Instance gameId={gameId} spec={spec} />
    </Suspense>
  );
}

/** Host for `problem-arcade:<pluginId>` — one problem, its own keyboard game. */
export function ProblemArcadeDojoPage() {
  const runtime = useAppRuntime();
  const gameId = useDojoDialogSelector((dialog) => dialog.gameId);
  const { catalog, loading: catalogLoading } = useCatalog();
  const pluginId = gameId ? pluginIdFromProblemArcadeGameId(gameId) : null;
  const kind = problemArcadeEngineForPlugin(pluginId);
  const catalogItem = useMemo(
    () => (catalogLoading ? undefined : catalogItemForProblemArcade(catalog, pluginId)),
    [catalog, catalogLoading, pluginId],
  );

  useEffect(() => {
    if (catalogLoading || !gameId || !pluginId || !kind || catalogItem) return;
    closeDojo(runtime);
  }, [catalogItem, catalogLoading, gameId, kind, pluginId, runtime]);

  if (catalogLoading) return <ArcadeNotice>Checking Game Dojo access…</ArcadeNotice>;
  if (!gameId || !pluginId || !kind || !catalogItem) {
    return <ArcadeNotice>This problem has no game Dojo yet.</ArcadeNotice>;
  }

  // The plan gate for every game, this one included, is the dialog host's
  // (`games`); this page adds the problem's own Free/Pro access.
  return (
    <CatalogItemGate
      item={catalogItem}
      requirePractice
      resolvingFallback={<ArcadeNotice>Checking Game Dojo access…</ArcadeNotice>}
    >
      <LoadedProblemArcadeDojo
        gameId={gameId}
        pluginId={pluginId}
        kind={kind}
        catalogItem={catalogItem}
      />
    </CatalogItemGate>
  );
}
