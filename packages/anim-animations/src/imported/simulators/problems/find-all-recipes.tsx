import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { layeredLayout } from '@linear-anim/runtime';

export interface RInput {
  recipes: string[];
  ingredients: string[][];
  supplies: string[];
}

interface RState {
  adj: number[][];
  pos: [number, number][];
  labels: string[];
  isRecipe: boolean[];
  color: number[]; // 0 unavailable, 2 in-queue (available), 1 consumed/made
  active: number | null;
  queue: number[];
  indeg: number[];
  made: number[]; // recipe nodes proven makeable, in order
  done: boolean;
}

/** The ingredient → recipe graph both replays draw: node labels, edges, in-degrees, layout. */
export function buildRecipeGraph({ recipes, ingredients, supplies }: RInput) {
  // Node set: every distinct ingredient/supply plus every recipe.
  const labels: string[] = [];
  const idx = new Map<string, number>();
  const add = (name: string) => {
    if (!idx.has(name)) {
      idx.set(name, labels.length);
      labels.push(name);
    }
    return idx.get(name) as number;
  };
  supplies.forEach(add);
  ingredients.forEach((list) => list.forEach(add));
  recipes.forEach(add);

  const n = labels.length;
  const recipeSet = new Set(recipes);
  const isRecipe = labels.map((l) => recipeSet.has(l));

  const adj: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array<number>(n).fill(0);
  recipes.forEach((r, i) => {
    const rv = idx.get(r) as number;
    indeg[rv] = ingredients[i]!.length;
    for (const ing of ingredients[i]!) {
      const iv = idx.get(ing) as number;
      adj[iv]!.push(rv); // ingredient → recipe
    }
  });

  // Layered layout: supplies, then recipes ordered by dependency depth.
  const supplyNodes = supplies.map((s) => idx.get(s) as number);
  const recipeNodes = recipes.map((r) => idx.get(r) as number);
  const pos = layeredLayout([supplyNodes, recipeNodes], n);
  return { labels, idx, n, isRecipe, adj, indeg, supplyNodes, recipeNodes, pos };
}

function record(input: RInput): Frame<RState>[] {
  const { supplies } = input;
  const { labels, n, isRecipe, adj, indeg, supplyNodes, recipeNodes, pos } =
    buildRecipeGraph(input);

  // supplies are available from the start
  const color = new Array<number>(n).fill(0);
  for (const sv of supplyNodes) color[sv] = 2;
  const queue: number[] = supplyNodes.slice();
  const made: number[] = [];
  const { emit, frames } = createRecorder<RState>(() => ({
    adj: adj,
    pos: pos,
    labels: labels,
    isRecipe: isRecipe,
    color: color.slice(),
    queue: queue.slice(),
    indeg: indeg.slice(),
    made: made.slice(),
    active: null,
    done: false,
  }));

  emit(
    'INIT',
    'build graph',
    'inDeg counts how many ingredients each recipe still needs, and every ingredient points at the recipes that use it. A recipe is made when its count hits zero; a cycle never gets there.',
    { active: null },
  );

  emit(
    'SEED',
    `available [${supplies.join(', ')}]`,
    `The supplies [${supplies.join(', ')}] are available with nothing to wait on, so they seed the queue.`,
    { active: null },
  );

  while (queue.length > 0) {
    const v = queue.shift() as number;
    color[v] = 1;
    emit(
      'POP',
      `have ${labels[v]}`,
      adj[v]!.length > 0
        ? `"${labels[v]}" is now available — release it to every recipe that depends on it.`
        : `"${labels[v]}" is available, but no recipe lists it, so no count changes.`,
      { active: v },
    );

    for (const nb of adj[v]!) {
      indeg[nb]!--;
      if (indeg[nb] === 0) {
        color[nb] = 2;
        queue.push(nb);
        made.push(nb);
        emit(
          'MADE',
          `make ${labels[nb]}`,
          `"${labels[v]}" was the last ingredient "${labels[nb]}" was waiting on — all its inputs are ready, so "${labels[nb]}" is makeable. Add it to the answer and queue it as a new ingredient.`,
          { active: v },
        );
      } else {
        emit(
          'WAIT',
          `${labels[nb]} needs ${indeg[nb]}`,
          `"${labels[nb]}" still needs ${indeg[nb]} more ingredient${indeg[nb] === 1 ? '' : 's'} before it can be made.`,
          { active: nb },
        );
      }
    }
  }

  const answer = made.map((m) => labels[m]);
  const stuck = recipeNodes.filter((r) => indeg[r]! > 0).map((r) => labels[r]);
  emit(
    'DONE',
    `recipes ${answer.length}`,
    `Queue drained — the makeable recipes are [${answer.join(', ')}].${
      stuck.length > 0
        ? ` ${stuck.join(', ')} still wait${stuck.length === 1 ? 's' : ''} on an ingredient that never arrived, so ${stuck.length === 1 ? 'it is' : 'they are'} left out.`
        : ''
    }`,
    { active: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RState>) {
  const s = frame.state;
  const recipeCount = s.isRecipe.filter(Boolean).length;
  const rail = (
    <>
      <RailStack
        label="queue"
        items={s.queue.map((n) => s.labels[n] ?? '')}
        topLabel="front"
        highlightEnd="bottom"
      />
      <RailStack label="made" items={s.made.map((m) => s.labels[m] ?? '')} />
      <RailGroup label="scan">
        <RailStat k="current" v={s.active !== null ? s.labels[s.active] : '—'} tone="accent" />
        <RailStat k="done" v={`${s.made.length}/${recipeCount}`} />
      </RailGroup>
      {s.done && (
        <RailResult
          label="recipes"
          value={`[${s.made.map((m) => s.labels[m]).join(', ')}]`}
          tone={s.made.length > 0 ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          if (!s.isRecipe[node]) return { text: 'supply', tone: 'muted' };
          if (s.color[node] === 1) return { text: '✓', tone: 'good' };
          const deg = s.indeg[node];
          return { text: `need:${deg}`, tone: deg === 0 ? 'good' : 'warn' };
        }}
        label={(n) => s.labels[n]!}
        activeNode={s.active}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const recipeCount = s.isRecipe.filter(Boolean).length;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow
        k="queue"
        v={s.queue.length ? `[${s.queue.map((n) => s.labels[n]).join(', ')}]` : '∅'}
      />
      <VizStatRow
        k="made"
        v={s.made.length ? `[${s.made.map((m) => s.labels[m]).join(', ')}]` : '∅'}
      />
      <VizStatRow k="recipes done" v={`${s.made.length} / ${recipeCount}`} />
    </VizInspector>
  );
}

const SANDWICH: RInput = {
  recipes: ['bread', 'sandwich'],
  ingredients: [
    ['yeast', 'flour'],
    ['bread', 'meat'],
  ],
  supplies: ['yeast', 'flour', 'meat'],
};

// Recipes listed before the recipes they need, plus a cake ⇄ pie cycle that must stay unmade.
const OUT_OF_ORDER: RInput = {
  recipes: ['burger', 'sandwich', 'bread', 'cake', 'pie'],
  ingredients: [
    ['sandwich', 'meat', 'bread'],
    ['bread', 'meat'],
    ['yeast', 'flour'],
    ['pie', 'sugar'],
    ['cake', 'flour'],
  ],
  supplies: ['yeast', 'flour', 'meat', 'sugar'],
};

export const manifestId = 'imp-15-find-all-possible-recipes-from-given-supplies';
export const title = 'Find All Possible Recipes from Given Supplies';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'sandwich', label: 'bread → sandwich', value: SANDWICH },
    {
      id: 'out-of-order',
      label: 'listed out of order · cake ⇄ pie',
      value: OUT_OF_ORDER,
      hint: '[bread, sandwich, burger] in any order: burger and sandwich are listed before the recipes they need, and cake and pie each wait on the other, so both stay at count 1 and are left out.',
    },
  ] satisfies SampleInput<RInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RState | undefined;
    return { ok: true, label: `made ${s ? s.made.length : 0}` };
  },
};
