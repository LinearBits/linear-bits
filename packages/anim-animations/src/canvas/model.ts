import { deriveCuratedScene } from './curatedScenes';
import {
  isRecord,
  semanticText,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmNodeData,
  type AlgorithmScene,
  type CanvasAxis,
  type CanvasTone,
} from './scenePrimitives';
import {
  adjacencyScene,
  conceptScene,
  databaseTableScene,
  edgeListGraphScene,
  frameStructureScene,
  linkedStructureScene,
  objectGraphScene,
  recordTreeScene,
  recursionScene,
} from './sceneStructureBuilders';
import {
  dynamicProgrammingScene,
  geometryScene,
  hashMapScene,
  intervalTimelineScene,
  matrixScene,
  multiLaneSequenceScene,
  numericRangeScene,
  polarAngleScene,
  priorityQueueScene,
  rectangleScene,
  sequenceScene,
  skylineScene,
  sortingScene,
  structuredArrayScene,
  taskScheduleScene,
  versionHistoryScene,
} from './sceneSequenceBuilders';

export type {
  AlgorithmCanvasMeta,
  AlgorithmNode,
  AlgorithmNodeData,
  AlgorithmScene,
  CanvasAxis,
  CanvasTone,
};

const layoutCache = new WeakMap<AlgorithmCanvasMeta, AlgorithmScene['layout']>();

function preferredLayout(meta: AlgorithmCanvasMeta): AlgorithmScene['layout'] {
  let layout = layoutCache.get(meta);
  if (layout === undefined) {
    layout = computePreferredLayout(meta);
    layoutCache.set(meta, layout);
  }
  return layout;
}

const LAYOUT_WORD_CACHE = new Map<string, RegExp>();

function layoutWordRegex(term: string): RegExp {
  let re = LAYOUT_WORD_CACHE.get(term);
  if (!re) {
    re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    LAYOUT_WORD_CACHE.set(term, re);
  }
  return re;
}

function computePreferredLayout(meta: AlgorithmCanvasMeta): AlgorithmScene['layout'] {
  const text = semanticText(meta);
  const category = meta.category?.toLowerCase() ?? '';
  const includes = (...terms: string[]) => terms.some((term) => text.includes(term));
  const words = (...terms: string[]) => terms.some((term) => layoutWordRegex(term).test(text));
  if (
    category === 'matrices' ||
    includes(
      'matrix',
      'board',
      'grid',
      'maze',
      'sudoku',
      'island',
      'word search',
      'room cleaner',
      '2d range',
      'two-dimensional',
    )
  ) {
    return 'grid';
  }
  if (category === 'intervals') {
    return includes('nearest store', 'is square', 'is overlapped', 'rectangle overlap')
      ? 'geometry'
      : 'timeline';
  }
  if (category === 'linked-lists') return 'list';
  if (category === 'dynamic-programming') return 'sequence';
  if (category === 'backtracking') return 'recursion';
  if (category === 'graph') return includes('parentheses') ? 'recursion' : 'graph';
  if (['trees', 'tree', 'tries', 'trie', 'hash-maps'].includes(category)) return 'tree';
  if (['arrays', 'strings', 'binary-search'].includes(category)) return 'sequence';
  if (category === 'math') {
    return includes('closest point', 'visible point', 'is square', 'detect squares', 'geometry')
      ? 'geometry'
      : 'sequence';
  }
  if (category === 'streams-io') {
    return words('tree', 'trie', 'heap') ||
      includes('kth largest', 'median in stream', 'merge k sorted')
      ? 'tree'
      : 'sequence';
  }
  if (category === 'design') {
    if (includes('detect squares')) return 'geometry';
    if (includes('lru cache')) return 'list';
    if (includes('meeting room')) return 'timeline';
    if (
      words('tree', 'trie', 'heap', 'dictionary') ||
      includes('server', 'stock price fluctuation')
    )
      return 'tree';
    return 'sequence';
  }
  if (includes('interval', 'meeting', 'calendar', 'range module', 'skyline', 'painted area')) {
    return 'timeline';
  }
  if (includes('linked list', 'random pointer', 'list cycle')) {
    return 'list';
  }
  if (words('tree', 'trie', 'heap', 'bst', 'cache') || includes('directory', 'hash map')) {
    return 'tree';
  }
  if (
    includes(
      'backtracking',
      'subsets',
      'permutation',
      'combination',
      'parentheses',
      'cartesian product',
      'decode numbers',
      'restore ip',
    )
  ) {
    return 'recursion';
  }
  if (
    words('graph', 'bfs', 'dfs', 'dijkstra') ||
    includes('topological', 'union find', 'course schedule')
  ) {
    return 'graph';
  }
  if (
    includes(
      'closest point',
      'detect squares',
      'visible point',
      'is square',
      'nearest bike',
      'nearest store',
      'meeting point',
      'geometry',
    )
  ) {
    return 'geometry';
  }
  return 'sequence';
}

export function deriveAlgorithmScene(
  meta: AlgorithmCanvasMeta,
  stateValue: unknown,
  moveType = 'STEP',
): AlgorithmScene {
  const state = isRecord(stateValue) ? stateValue : { value: stateValue };
  const curated = deriveCuratedScene(meta, state, moveType);
  if (curated) return curated;
  const concept = conceptScene(meta, state);
  if (concept) return concept;
  const database = databaseTableScene(meta, state, moveType);
  if (database) return database;
  if (meta.category === 'dynamic-programming') {
    const table = matrixScene(meta, state, moveType);
    if (table) return table;
  }

  const preferred = preferredLayout(meta);
  if (preferred === 'grid') {
    return (
      taskScheduleScene(state, moveType) ??
      matrixScene(meta, state, moveType) ??
      dynamicProgrammingScene(meta, state, moveType, 'grid') ??
      frameStructureScene(meta, state, moveType, 'grid')
    );
  }
  if (preferred === 'graph') {
    return (
      adjacencyScene(state) ??
      edgeListGraphScene(meta, state) ??
      matrixScene(meta, state, moveType) ??
      frameStructureScene(meta, state, moveType, 'graph')
    );
  }
  if (preferred === 'tree') {
    const tree =
      priorityQueueScene(state, moveType) ??
      recordTreeScene(meta, state) ??
      hashMapScene(meta, state, moveType) ??
      objectGraphScene(state, moveType) ??
      sequenceScene(meta, state, moveType);
    return tree?.layout === 'tree' ? tree : frameStructureScene(meta, state, moveType, 'tree');
  }
  if (preferred === 'list') {
    return (
      linkedStructureScene(meta, state, moveType) ??
      frameStructureScene(meta, state, moveType, 'list')
    );
  }
  if (preferred === 'timeline') {
    return (
      skylineScene(state, moveType) ??
      intervalTimelineScene(meta, state, moveType) ??
      frameStructureScene(meta, state, moveType, 'timeline')
    );
  }
  if (preferred === 'recursion') {
    return (
      recursionScene(meta, state, moveType) ??
      frameStructureScene(meta, state, moveType, 'recursion')
    );
  }
  if (preferred === 'geometry') {
    return (
      rectangleScene(state, moveType) ??
      polarAngleScene(state, moveType) ??
      geometryScene(meta, state, moveType) ??
      frameStructureScene(meta, state, moveType, 'geometry')
    );
  }

  return (
    versionHistoryScene(state, moveType) ??
    numericRangeScene(meta, state, moveType) ??
    dynamicProgrammingScene(meta, state, moveType, 'sequence') ??
    sortingScene(meta, state, moveType) ??
    multiLaneSequenceScene(state, moveType) ??
    structuredArrayScene(meta, state, moveType) ??
    sequenceScene(meta, state, moveType) ??
    frameStructureScene(meta, state, moveType, 'sequence')
  );
}
