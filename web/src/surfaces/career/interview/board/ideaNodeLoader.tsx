/**
 * Code-split card kinds. Each kind's module (body, badge, settings, actions,
 * link and summary) is imported once, the first time a card of that kind
 * renders or is about to be made, so a board downloads only the kinds it
 * shows. Until then the card draws a light placeholder in its own frame;
 * `ideaNodeManifest` covers what the board needs sooner.
 */
import { useCallback, useSyncExternalStore, type ComponentType } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaKind, IdeaNote } from './ideaBoardDocument';
import type { LazyIdeaKind } from './ideaNodeManifest';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';

const LOADERS: { readonly [K in LazyIdeaKind]: () => Promise<IdeaNodeKindModule> } = {
  code: () => import('./IdeaCodeCardBody').then((module) => module.CODE_NODE),
  whiteboard: () => import('./IdeaWhiteboardCardBody').then((module) => module.SKETCH_NODE),
  image: () => import('./IdeaImageCardBody').then((module) => module.IMAGE_NODE),
  problem: () => import('./IdeaProblemCardBody').then((module) => module.PROBLEM_NODE),
  room: () => import('./IdeaRoomCardBody').then((module) => module.ROOM_NODE),
  metric: () => import('./IdeaMetricCardBody').then((module) => module.METRIC_NODE),
  interview: () => import('./IdeaInterviewCardBody').then((module) => module.INTERVIEW_NODE),
  tool: () => import('./IdeaToolCardBody').then((module) => module.TOOL_NODE),
  app: () => import('./IdeaAppCardBody').then((module) => module.APP_NODE),
  doc: () => import('./IdeaDocCardBody').then((module) => module.DOC_NODE),
  animation: () => import('./IdeaAnimationCardBody').then((module) => module.ANIMATION_NODE),
  'ds-visualizer': () =>
    import('./IdeaDsVisualizerCardBody').then((module) => module.DS_VISUALIZER_NODE),
  'trace-table': () => import('./IdeaTraceTableCardBody').then((module) => module.TRACE_TABLE_NODE),
  'complexity-calc': () =>
    import('./IdeaComplexityCardBody').then((module) => module.COMPLEXITY_CALC_NODE),
  'recursion-tree': () =>
    import('./IdeaRecursionTreeCardBody').then((module) => module.RECURSION_TREE_NODE),
  'pattern-archetype': () =>
    import('./IdeaPatternCardBody').then((module) => module.PATTERN_ARCHETYPE_NODE),
  'test-matrix': () => import('./IdeaTestMatrixCardBody').then((module) => module.TEST_MATRIX_NODE),
  'scene-link': () => import('./IdeaSceneLinkCardBody').then((module) => module.SCENE_LINK_NODE),
  'dojo-mini': () => import('./IdeaDojoMiniCardBody').then((module) => module.DOJO_MINI_NODE),
  'anim-code': () => import('./IdeaAnimCodeCardBody').then((module) => module.ANIM_CODE_NODE),
  similar: () => import('./IdeaSimilarCardBody').then((module) => module.SIMILAR_NODE),
  doodle: () => import('./IdeaDoodleCardBody').then((module) => module.DOODLE_NODE),
  simulator: () => import('./IdeaSimulatorCardBody').then((module) => module.SIMULATOR_NODE),
  'problem-tree': () =>
    import('./IdeaProblemTreeCardBody').then((module) => module.PROBLEM_TREE_NODE),
};

/**
 * What a problem's reference solution (a code card added from a problem card,
 * Pro content) reads as wherever its code may not show: before the code kind
 * has loaded, and to a viewer its gate keeps out.
 */
export const REFERENCE_SOLUTION_LINE = 'Reference solution';

export function isReferenceSolution(note: Pick<IdeaNote, 'kind' | 'meta'>): boolean {
  return note.kind === 'code' && note.meta.reference === true;
}

/** `waiting`: not asked for yet, or on the way. Changes only when a load settles. */
type KindStatus = 'ready' | 'waiting' | 'failed';

interface NodeLoaderStore {
  loaded: Map<IdeaKind, IdeaNodeKindModule>;
  pending: Map<IdeaKind, Promise<IdeaNodeKindModule>>;
  failed: Set<IdeaKind>;
  listeners: Set<() => void>;
}

const NODE_LOADER_TOKEN = createRuntimeToken<NodeLoaderStore>('career/idea-node-loader');

function storeOf(runtime: AppRuntime): NodeLoaderStore {
  return runtime.get(NODE_LOADER_TOKEN, () => ({
    loaded: new Map(),
    pending: new Map(),
    failed: new Set(),
    listeners: new Set(),
  }));
}

function emit(store: NodeLoaderStore): void {
  for (const listener of store.listeners) listener();
}

function isLazyKind(kind: IdeaKind): kind is LazyIdeaKind {
  return Object.hasOwn(LOADERS, kind);
}

function statusOf(store: NodeLoaderStore, kind: IdeaKind): KindStatus {
  if (!isLazyKind(kind) || store.loaded.has(kind)) return 'ready';
  return store.failed.has(kind) ? 'failed' : 'waiting';
}

/** The kind's full module once it has loaded; eager kinds never appear here. */
export function loadedNodeKind(
  kind: IdeaKind,
  runtime: AppRuntime = currentAppRuntime(),
): IdeaNodeKindModule | undefined {
  return storeOf(runtime).loaded.get(kind);
}

/**
 * Import a kind's module (once; a failed chunk load is retried on the next
 * call). Resolves at once for the board's own kinds.
 */
export function loadNodeKind(
  kind: IdeaKind,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  if (!isLazyKind(kind) || !runtime) return Promise.resolve();
  const store = storeOf(runtime);
  if (store.loaded.has(kind)) return Promise.resolve();
  const inFlight = store.pending.get(kind);
  if (inFlight) return inFlight.then(() => undefined);
  const next = LOADERS[kind]();
  store.pending.set(kind, next);
  if (store.failed.delete(kind)) emit(store);
  return next.then(
    (module) => {
      store.loaded.set(kind, module);
      store.pending.delete(kind);
      emit(store);
    },
    (error: unknown) => {
      store.pending.delete(kind);
      store.failed.add(kind);
      emit(store);
      throw error;
    },
  );
}

/** Warm several kinds at once; never rejects (a card that still fails says so itself). */
export function preloadNodeKinds(
  kinds: Iterable<IdeaKind>,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const store = storeOf(runtime);
  const wanted = [...new Set(kinds)].filter((kind) => statusOf(store, kind) !== 'ready');
  return Promise.allSettled(wanted.map((kind) => loadNodeKind(kind, runtime))).then(
    () => undefined,
  );
}

/**
 * Every code-split kind, one after another.
 */
export async function preloadAllNodeKinds(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  for (const kind of Object.keys(LOADERS) as LazyIdeaKind[]) await loadNodeKind(kind, runtime);
}

/** Re-renders when the kind's module arrives (or fails). */
export function useNodeKindStatus(kind: IdeaKind): KindStatus {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => statusOf(storeOf(runtime), kind), [kind, runtime]);
  return useSyncExternalStore(subscribe, read, () => 'waiting');
}

/** What a card shows while its kind's code is on the way: its own text, muted. */
function NodeBodyPlaceholder({
  note,
  far,
  status,
  runtime,
}: Pick<IdeaNodeBodyProps, 'note' | 'far'> & { status: KindStatus; runtime: AppRuntime }) {
  if (status === 'failed') {
    return (
      <div className="idea-node__lazy" role="alert">
        <p className="idea-node__lazy-text">This card could not load.</p>
        <button
          tabIndex={0}
          type="button"
          className="idea-node__lazy-retry nodrag"
          onClick={(event) => {
            event.stopPropagation();
            void loadNodeKind(note.kind, runtime).catch(() => {});
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  const text = isReferenceSolution(note)
    ? REFERENCE_SOLUTION_LINE
    : far || note.body.startsWith('data:')
      ? ''
      : note.body.slice(0, 280).trim();
  return (
    <div className="idea-node__lazy" aria-busy="true">
      {text ? <p className="idea-node__lazy-text">{text}</p> : null}
    </div>
  );
}

/**
 * A kind's body that loads its module on first render.
 */
export function lazyNodeBody(kind: LazyIdeaKind): ComponentType<IdeaNodeBodyProps> {
  function LazyNodeBody(props: IdeaNodeBodyProps) {
    const runtime = useAppRuntime();
    const store = storeOf(runtime);
    const status = useNodeKindStatus(kind);
    const module = store.loaded.get(kind);
    if (status === 'waiting' && !store.pending.has(kind))
      void loadNodeKind(kind, runtime).catch(() => {});
    if (module) return <module.Body {...props} />;
    return (
      <NodeBodyPlaceholder note={props.note} far={props.far} status={status} runtime={runtime} />
    );
  }
  LazyNodeBody.displayName = `LazyNodeBody(${kind})`;
  return LazyNodeBody;
}
