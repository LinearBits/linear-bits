import {
  DATA_STRUCTURE_MEMORY_HUB_SPECS,
  type DataStructureMemoryHubCourseId,
} from '@/content/dataStructureMemoryHubSpecs';
import type { DataStructureMemoryHubCard } from './buildDataStructureMemoryHub';

export type DataStructureMemoryFamilyId =
  (typeof DATA_STRUCTURE_MEMORY_HUB_SPECS)[number]['families'][number]['id'];

export type DataStructureMemorySceneFocus = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotate?: number;
};

type DataStructureMemoryVisualTemplate = {
  kind: DataStructureMemoryHubCourseId;
  variant: string;
  familyLabel: string;
  guideLabel: string;
  focus: DataStructureMemorySceneFocus;
};

export const DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY = {
  'string-counter-vault': {
    kind: 'strings',
    variant: 'counter-vault',
    familyLabel: 'Counter vault',
    guideLabel: 'circle the ledger',
    focus: { x: 84, y: 93, rx: 52, ry: 38, rotate: -2 },
  },
  'string-window-train': {
    kind: 'strings',
    variant: 'window-train',
    familyLabel: 'Window train',
    guideLabel: 'guard this window',
    focus: { x: 160, y: 94, rx: 65, ry: 39, rotate: 1 },
  },
  'string-mirror-hall': {
    kind: 'strings',
    variant: 'mirror-hall',
    familyLabel: 'Mirror hall',
    guideLabel: 'meet in the middle',
    focus: { x: 160, y: 92, rx: 130, ry: 39, rotate: -1 },
  },
  'string-parser-desk': {
    kind: 'strings',
    variant: 'parser-desk',
    familyLabel: 'Parser desk',
    guideLabel: 'protect parser state',
    focus: { x: 101, y: 92, rx: 63, ry: 42, rotate: 2 },
  },
  'string-prefix-archive': {
    kind: 'strings',
    variant: 'prefix-archive',
    familyLabel: 'Prefix archive',
    guideLabel: 'keep the solved prefix',
    focus: { x: 93, y: 94, rx: 67, ry: 39, rotate: -1 },
  },
  'string-transform-workshop': {
    kind: 'strings',
    variant: 'transform-workshop',
    familyLabel: 'Transform workshop',
    guideLabel: 'seal the output frontier',
    focus: { x: 231, y: 94, rx: 62, ry: 40, rotate: 2 },
  },
  'hash-ledger': {
    kind: 'hash-maps',
    variant: 'frequency-ledger',
    familyLabel: 'Frequency ledger',
    guideLabel: 'update one running truth',
    focus: { x: 244, y: 126, rx: 51, ry: 23, rotate: -2 },
  },
  'hash-ranking-dock': {
    kind: 'hash-maps',
    variant: 'ranking-dock',
    familyLabel: 'Ranking dock',
    guideLabel: 'rank after counting',
    focus: { x: 244, y: 73, rx: 51, ry: 25, rotate: 1 },
  },
  'hash-complement-gate': {
    kind: 'hash-maps',
    variant: 'complement-gate',
    familyLabel: 'Complement gate',
    guideLabel: 'seek before storing',
    focus: { x: 132, y: 90, rx: 35, ry: 34, rotate: -3 },
  },
  'hash-identity-lab': {
    kind: 'hash-maps',
    variant: 'identity-lab',
    familyLabel: 'Identity lab',
    guideLabel: 'canonicalize the key',
    focus: { x: 57, y: 90, rx: 40, ry: 29, rotate: 2 },
  },
  'list-pointer-workbench': {
    kind: 'linked-lists',
    variant: 'pointer-workbench',
    familyLabel: 'Pointer workbench',
    guideLabel: 'save next before rewiring',
    focus: { x: 120, y: 100, rx: 70, ry: 36, rotate: -2 },
  },
  'list-cycle-track': {
    kind: 'linked-lists',
    variant: 'cycle-track',
    familyLabel: 'Cycle track',
    guideLabel: 'watch the fast pointer',
    focus: { x: 188, y: 101, rx: 80, ry: 55, rotate: 3 },
  },
  'list-merge-lane': {
    kind: 'linked-lists',
    variant: 'merge-lane',
    familyLabel: 'Merge lane',
    guideLabel: 'choose the smaller head',
    focus: { x: 151, y: 111, rx: 67, ry: 54, rotate: -2 },
  },
  'list-intersection-yard': {
    kind: 'linked-lists',
    variant: 'intersection-yard',
    familyLabel: 'Intersection yard',
    guideLabel: 'align the shared tail',
    focus: { x: 190, y: 100, rx: 48, ry: 47, rotate: 2 },
  },
  'list-copy-maze': {
    kind: 'linked-lists',
    variant: 'copy-shape-maze',
    familyLabel: 'Copy and shape maze',
    guideLabel: 'map identity first',
    focus: { x: 153, y: 100, rx: 106, ry: 55, rotate: -1 },
  },
  'stack-unfinished-desk': {
    kind: 'stacks-queues',
    variant: 'unfinished-work',
    familyLabel: 'Unfinished work',
    guideLabel: 'close the latest opener',
    focus: { x: 79, y: 98, rx: 47, ry: 68, rotate: -2 },
  },
  'stack-expression-foundry': {
    kind: 'stacks-queues',
    variant: 'expression-foundry',
    familyLabel: 'Expression foundry',
    guideLabel: 'fire by precedence',
    focus: { x: 79, y: 100, rx: 50, ry: 67, rotate: 2 },
  },
  'stack-monotonic-roof': {
    kind: 'stacks-queues',
    variant: 'monotonic-roof',
    familyLabel: 'Monotonic roof',
    guideLabel: 'pop the defeated top',
    focus: { x: 238, y: 102, rx: 66, ry: 50, rotate: -2 },
  },
  'queue-rolling-line': {
    kind: 'stacks-queues',
    variant: 'rolling-service-line',
    familyLabel: 'Rolling service line',
    guideLabel: 'expire the oldest',
    focus: { x: 239, y: 104, rx: 67, ry: 31, rotate: 1 },
  },
  'stack-augmented-toolbox': {
    kind: 'stacks-queues',
    variant: 'augmented-toolbox',
    familyLabel: 'Augmented toolbox',
    guideLabel: 'carry the snapshot',
    focus: { x: 79, y: 100, rx: 48, ry: 67, rotate: -1 },
  },
  'tree-traversal-trails': {
    kind: 'trees',
    variant: 'traversal-trails',
    familyLabel: 'Traversal trails',
    guideLabel: 'follow the visit order',
    focus: { x: 126, y: 97, rx: 94, ry: 70, rotate: -2 },
  },
  'tree-level-balcony': {
    kind: 'trees',
    variant: 'level-view-balcony',
    familyLabel: 'Level and view',
    guideLabel: 'freeze this level',
    focus: { x: 160, y: 97, rx: 99, ry: 27, rotate: 1 },
  },
  'tree-bst-orchard': {
    kind: 'trees',
    variant: 'bst-orchard',
    familyLabel: 'BST orchard',
    guideLabel: 'carry the bounds',
    focus: { x: 160, y: 48, rx: 27, ry: 26, rotate: -3 },
  },
  'tree-ancestry-court': {
    kind: 'trees',
    variant: 'ancestry-court',
    familyLabel: 'Ancestry court',
    guideLabel: 'join the two paths',
    focus: { x: 91, y: 97, rx: 31, ry: 29, rotate: 2 },
  },
  'tree-shape-clinic': {
    kind: 'trees',
    variant: 'shape-clinic',
    familyLabel: 'Shape clinic',
    guideLabel: 'measure through the parent',
    focus: { x: 160, y: 103, rx: 115, ry: 68, rotate: -1 },
  },
  'tree-conversion-workshop': {
    kind: 'trees',
    variant: 'conversion-workshop',
    familyLabel: 'Conversion workshop',
    guideLabel: 'preserve traversal order',
    focus: { x: 229, y: 128, rx: 68, ry: 45, rotate: 2 },
  },
  'tree-codec-vault': {
    kind: 'trees',
    variant: 'codec-vault',
    familyLabel: 'Codec vault',
    guideLabel: 'keep the null markers',
    focus: { x: 160, y: 165, rx: 104, ry: 23, rotate: -1 },
  },
  'trie-prefix-gate': {
    kind: 'tries',
    variant: 'prefix-gate',
    familyLabel: 'Prefix gate',
    guideLabel: 'separate prefix from word',
    focus: { x: 105, y: 84, rx: 31, ry: 29, rotate: -3 },
  },
  'trie-suffix-observatory': {
    kind: 'tries',
    variant: 'suffix-observatory',
    familyLabel: 'Suffix observatory',
    guideLabel: 'circle the shared suffix path',
    focus: { x: 150, y: 127, rx: 92, ry: 52, rotate: 2 },
  },
  'heap-priority-dock': {
    kind: 'heaps',
    variant: 'priority-dock',
    familyLabel: 'Priority dock',
    guideLabel: 'repair one root path',
    focus: { x: 119, y: 49, rx: 27, ry: 26, rotate: -2 },
  },
  'matrix-search-staircase': {
    kind: 'matrices',
    variant: 'search-staircase',
    familyLabel: 'Search staircase',
    guideLabel: 'remove a row or column',
    focus: { x: 232, y: 77, rx: 47, ry: 44, rotate: -2 },
  },
  'matrix-boundary-walk': {
    kind: 'matrices',
    variant: 'boundary-walk',
    familyLabel: 'Boundary walk',
    guideLabel: 'move this boundary inward',
    focus: { x: 160, y: 106, rx: 112, ry: 66, rotate: 1 },
  },
  'matrix-transform-workshop': {
    kind: 'matrices',
    variant: 'matrix-transform',
    familyLabel: 'Transform workshop',
    guideLabel: 'map this coordinate',
    focus: { x: 178, y: 106, rx: 79, ry: 59, rotate: -2 },
  },
  'matrix-flood-field': {
    kind: 'matrices',
    variant: 'flood-field',
    familyLabel: 'Flood field',
    guideLabel: 'mark on entry',
    focus: { x: 142, y: 106, rx: 67, ry: 53, rotate: 3 },
  },
  'matrix-path-greenhouse': {
    kind: 'matrices',
    variant: 'path-greenhouse',
    familyLabel: 'Path greenhouse',
    guideLabel: 'cache the continuation',
    focus: { x: 179, y: 121, rx: 82, ry: 50, rotate: -1 },
  },
  'database-ranking-floor': {
    kind: 'database',
    variant: 'partition-rank-floor',
    familyLabel: 'Partition and rank',
    guideLabel: 'rank inside the partition',
    focus: { x: 228, y: 103, rx: 72, ry: 50, rotate: 1 },
  },
  'database-join-desk': {
    kind: 'database',
    variant: 'join-bridge',
    familyLabel: 'Join and anti-join',
    guideLabel: 'decide the unmatched rows',
    focus: { x: 92, y: 116, rx: 66, ry: 30, rotate: -1 },
  },
  'database-group-ledger': {
    kind: 'database',
    variant: 'group-ledger',
    familyLabel: 'Group and having',
    guideLabel: 'filter groups after folding',
    focus: { x: 248, y: 58, rx: 60, ry: 26, rotate: 1 },
  },
  'database-self-join-ladder': {
    kind: 'database',
    variant: 'self-join-ladder',
    familyLabel: 'Self-join ladder',
    guideLabel: 'join child row to parent row',
    focus: { x: 208, y: 128, rx: 52, ry: 44, rotate: -2 },
  },
  'graph-traversal-terminal': {
    kind: 'graphs',
    variant: 'traversal-terminal',
    familyLabel: 'Traversal terminal',
    guideLabel: 'mark when discovered',
    focus: { x: 134, y: 49, rx: 27, ry: 26, rotate: -2 },
  },
  'graph-shortest-route': {
    kind: 'graphs',
    variant: 'shortest-route',
    familyLabel: 'Shortest route',
    guideLabel: 'settle the cheapest frontier',
    focus: { x: 158, y: 81, rx: 112, ry: 57, rotate: 1 },
  },
  'graph-dependency-yard': {
    kind: 'graphs',
    variant: 'dependency-yard',
    familyLabel: 'Dependency yard',
    guideLabel: 'release zero prerequisites',
    focus: { x: 218, y: 62, rx: 30, ry: 28, rotate: -2 },
  },
  'graph-component-forge': {
    kind: 'graphs',
    variant: 'component-forge',
    familyLabel: 'Component forge',
    guideLabel: 'merge the two roots',
    focus: { x: 119, y: 104, rx: 77, ry: 66, rotate: 3 },
  },
  'graph-cycle-color-lab': {
    kind: 'graphs',
    variant: 'cycle-color-lab',
    familyLabel: 'Cycle and color',
    guideLabel: 'check the seen neighbor',
    focus: { x: 158, y: 94, rx: 111, ry: 72, rotate: -1 },
  },
  'graph-bridge-foundry': {
    kind: 'graphs',
    variant: 'bridge-network-foundry',
    familyLabel: 'Bridge foundry',
    guideLabel: 'circle the low-link bridge',
    focus: { x: 223, y: 95, rx: 47, ry: 54, rotate: 2 },
  },
  'graph-state-expedition': {
    kind: 'graphs',
    variant: 'state-expedition',
    familyLabel: 'State expedition',
    guideLabel: 'carry the full state',
    focus: { x: 266, y: 126, rx: 28, ry: 27, rotate: -3 },
  },
  'design-contract-studio': {
    kind: 'design',
    variant: 'contract-state',
    familyLabel: 'State studio',
    guideLabel: 'protect the state contract',
    focus: { x: 160, y: 103, rx: 61, ry: 48, rotate: -2 },
  },
  'design-version-vault': {
    kind: 'design',
    variant: 'hierarchy-version',
    familyLabel: 'Hierarchy archive',
    guideLabel: 'preserve identity across versions',
    focus: { x: 160, y: 85, rx: 76, ry: 60, rotate: 2 },
  },
  'design-index-engine': {
    kind: 'design',
    variant: 'composite-index',
    familyLabel: 'Index workbench',
    guideLabel: 'keep store and index aligned',
    focus: { x: 160, y: 108, rx: 63, ry: 48, rotate: -1 },
  },
  'design-time-control': {
    kind: 'design',
    variant: 'temporal-scheduler',
    familyLabel: 'Time control',
    guideLabel: 'advance the correct clock',
    focus: { x: 183, y: 111, rx: 104, ry: 42, rotate: 1 },
  },
  'design-stream-pipeline': {
    kind: 'design',
    variant: 'stream-buffer',
    familyLabel: 'Stream buffer',
    guideLabel: 'carry only unread state',
    focus: { x: 163, y: 107, rx: 72, ry: 45, rotate: -2 },
  },
  'design-random-lab': {
    kind: 'design',
    variant: 'randomized-selector',
    familyLabel: 'Random search',
    guideLabel: 'map the draw to one candidate',
    focus: { x: 179, y: 112, rx: 101, ry: 39, rotate: 2 },
  },
  'design-service-gateway': {
    kind: 'design',
    variant: 'service-router',
    familyLabel: 'Service router',
    guideLabel: 'guard the routing identity',
    focus: { x: 160, y: 104, rx: 60, ry: 48, rotate: -1 },
  },
} as const satisfies Record<DataStructureMemoryFamilyId, DataStructureMemoryVisualTemplate>;

type DataStructureMemorySceneVariant =
  (typeof DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY)[DataStructureMemoryFamilyId]['variant'];

export type DataStructureMemorySceneModel = {
  cardId: string;
  cardSignature: string;
  kind: DataStructureMemoryHubCourseId;
  familyId: DataStructureMemoryFamilyId;
  familyLabel: string;
  variant: DataStructureMemorySceneVariant;
  tokens: readonly [string, string, string];
  focus: DataStructureMemorySceneFocus;
  guideLabel: string;
  visualToken: string;
  visualLabel: string;
  cue: string;
  description: string;
};

const TOKEN_STOP_WORDS = new Set([
  'a',
  'all',
  'an',
  'and',
  'as',
  'at',
  'by',
  'find',
  'for',
  'from',
  'in',
  'into',
  'is',
  'make',
  'of',
  'on',
  'the',
  'to',
  'with',
]);

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function compactToken(value: string): string {
  return value
    .replace(/[^a-z0-9+#]/gi, '')
    .slice(0, 9)
    .toUpperCase();
}

function problemTokens(
  card: Pick<
    DataStructureMemoryHubCard,
    'id' | 'title' | 'recognitionCue' | 'visualToken' | 'visualLabel'
  >,
) {
  const candidates = `${card.visualToken} ${card.visualLabel} ${card.title} ${card.recognitionCue}`
    .split(/[^a-z0-9+#]+/i)
    .map((token) => token.toLowerCase())
    .filter((token) => token.length > 1 && !TOKEN_STOP_WORDS.has(token))
    .map(compactToken)
    .filter(Boolean);
  const unique = [...new Set(candidates)];
  const signature = `M${stableHash(card.id).toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
  while (unique.length < 2) unique.push(signature.slice(unique.length, unique.length + 5));
  return [unique[0], unique[1], signature.slice(-6)] as [string, string, string];
}

function focusForCard(
  focus: DataStructureMemorySceneFocus,
  cardId: string,
): DataStructureMemorySceneFocus {
  const hash = stableHash(cardId);
  const xJitter = Number((((hash & 0x3ff) / 0x3ff) * 4 - 2).toFixed(2));
  const yJitter = Number(((((hash >>> 10) & 0x3ff) / 0x3ff) * 4 - 2).toFixed(2));
  const rotateJitter = Number(((((hash >>> 20) & 0xff) / 0xff) * 2 - 1).toFixed(2));
  return {
    ...focus,
    x: focus.x + xJitter,
    y: focus.y + yJitter,
    rotate: (focus.rotate ?? 0) + rotateJitter,
  };
}

export function resolveDataStructureMemorySceneModel(
  card: Pick<
    DataStructureMemoryHubCard,
    'id' | 'courseId' | 'familyId' | 'title' | 'recognitionCue' | 'visualToken' | 'visualLabel'
  >,
): DataStructureMemorySceneModel {
  const familyId = card.familyId as DataStructureMemoryFamilyId;
  const template = DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY[familyId];
  if (!template) {
    throw new Error(`No data-structure memory visual is registered for ${card.familyId}.`);
  }
  if (template.kind !== card.courseId) {
    throw new Error(
      `Memory visual ${card.familyId} belongs to ${template.kind}, not ${card.courseId}.`,
    );
  }

  const cardSignature = `M${stableHash(card.id)
    .toString(36)
    .toUpperCase()
    .padStart(6, '0')
    .slice(-6)}`;
  const cue = card.recognitionCue.trim();

  return {
    cardId: card.id,
    cardSignature,
    kind: template.kind,
    familyId,
    familyLabel: template.familyLabel,
    variant: template.variant,
    tokens: problemTokens(card),
    focus: focusForCard(template.focus, card.id),
    guideLabel: template.guideLabel,
    visualToken: card.visualToken,
    visualLabel: card.visualLabel,
    cue,
    description: `${card.title}. ${cue} Visual memory: ${card.visualLabel} Guided focus: ${template.guideLabel}.`,
  };
}
