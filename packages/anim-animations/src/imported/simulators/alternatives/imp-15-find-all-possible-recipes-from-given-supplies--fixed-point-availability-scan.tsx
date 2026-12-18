import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';
import { buildRecipeGraph, type RInput } from '../problems/find-all-recipes';

interface ScanState {
  adj: number[][];
  pos: [number, number][];
  labels: string[];
  isRecipe: boolean[];
  /** Node ids of every recipe, in list order. */
  recipeNodes: number[];
  available: boolean[];
  prepared: boolean[];
  /** Recipe node being scanned, or null. */
  active: number | null;
  /** [missing ingredient, recipe] edge that blocked the scan, or null. */
  missing: [number, number] | null;
  pass: number;
  changed: boolean;
  /** Ingredient lookups made so far — every pass re-checks every unprepared recipe. */
  lookups: number;
  result: number[];
  done: boolean;
}

function record(input: RInput): Frame<ScanState>[] {
  const { recipes, ingredients, supplies } = input;
  const { labels, idx, n, isRecipe, adj, recipeNodes, pos } = buildRecipeGraph(input);
  const available = new Array<boolean>(n).fill(false);
  const prepared = new Array<boolean>(recipes.length).fill(false);
  const result: number[] = [];
  let active: number | null = null;
  let missing: [number, number] | null = null;
  let pass = 0;
  let changed = true;
  let lookups = 0;

  const { emit, frames } = createRecorder<ScanState>(() => ({
    adj,
    pos,
    labels,
    isRecipe,
    recipeNodes,
    available: available.slice(),
    prepared: recipeNodes.map((_, i) => prepared[i]!),
    active,
    missing,
    pass,
    changed,
    lookups,
    result: result.slice(),
    done: false,
  }));

  for (const supply of supplies) available[idx.get(supply)!] = true;
  emit(
    'INIT',
    `available [${supplies.join(', ')}]`,
    `No in-degree counts and no queue: available starts as the supplies [${supplies.join(', ')}]. Sweep the recipe list again and again until a whole pass prepares nothing.`,
  );

  while (changed) {
    pass += 1;
    changed = false;
    active = null;
    missing = null;
    emit(
      'PASS',
      `pass ${pass}`,
      pass === 1
        ? `Pass 1: set changed = false and scan every recipe in list order.`
        : `The last pass prepared something, so run pass ${pass}: set changed = false and scan the list again.`,
    );
    for (let index = 0; index < recipes.length; index++) {
      const recipe = recipes[index]!;
      active = idx.get(recipe)!;
      missing = null;
      if (prepared[index]) {
        emit('SKIP', `skip ${recipe}`, `"${recipe}" was prepared in an earlier pass, so skip it.`);
        continue;
      }
      let canPrepare = true;
      const checked: string[] = [];
      for (const ingredient of ingredients[index]!) {
        lookups += 1;
        if (!available[idx.get(ingredient)!]) {
          canPrepare = false;
          missing = [idx.get(ingredient)!, active];
          break;
        }
        checked.push(ingredient);
      }
      if (!canPrepare) {
        const blocker = labels[missing![0]]!;
        emit(
          'MISSING',
          `${recipe} lacks ${blocker}`,
          `"${recipe}" needs "${blocker}", which is not available yet${checked.length > 0 ? ` (${checked.join(', ')} ${checked.length === 1 ? 'is' : 'are'})` : ''}. Stop checking and move on.`,
          {},
          'bad',
        );
        continue;
      }
      prepared[index] = true;
      available[active] = true;
      result.push(active);
      changed = true;
      emit(
        'PREPARE',
        `prepare ${recipe}`,
        `Every ingredient of "${recipe}" (${ingredients[index]!.join(', ')}) is available: mark it prepared, add it to available and the result, and set changed = true.`,
        {},
        'good',
      );
    }
  }

  active = null;
  missing = null;
  const answer = result.map((node) => labels[node]);
  const stuck = recipes.filter((_, i) => !prepared[i]);
  emit(
    'DONE',
    `recipes ${answer.length}`,
    `Pass ${pass} prepared nothing, so changed stays false and the loop stops after ${lookups} ingredient lookups. Return [${answer.join(', ')}]${stuck.length > 0 ? `; ${stuck.join(', ')} never became ready` : ''}.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ScanState>) {
  const s = frame.state;
  const recipeIndex = (node: number) => s.recipeNodes.indexOf(node);
  const color = (node: number) => {
    if (s.isRecipe[node]) return s.prepared[recipeIndex(node)] ? 1 : 0;
    return s.available[node] ? 2 : 0;
  };
  const missingCount = (node: number) =>
    s.adj.reduce(
      (count, targets, from) => (targets.includes(node) && !s.available[from] ? count + 1 : count),
      0,
    );
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="pass" v={s.pass || '—'} tone="accent" />
        <RailStat k="recipe" v={s.active !== null ? s.labels[s.active] : '—'} />
        <RailStat k="changed" v={s.pass === 0 ? '—' : String(s.changed)} />
        <RailStat k="lookups" v={s.lookups} />
      </RailGroup>
      <RailStack label="result" items={s.result.map((node) => s.labels[node] ?? '')} />
      {s.done && (
        <RailResult
          label="recipes"
          value={`[${s.result.map((node) => s.labels[node]).join(', ')}]`}
          tone={s.result.length > 0 ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${color(node)}`}
        nodeBadge={(node) => {
          if (!s.isRecipe[node]) return { text: 'supply', tone: 'muted' };
          if (s.prepared[recipeIndex(node)]) return { text: '✓', tone: 'good' };
          const lack = missingCount(node);
          return { text: `missing:${lack}`, tone: lack === 0 ? 'good' : 'warn' };
        }}
        label={(node) => s.labels[node]!}
        activeNode={s.active}
        inspectNode={s.missing ? s.missing[0] : null}
        highlightEdge={s.missing}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ScanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="pass" v={s.pass || '—'} />
      <VizStatRow k="scanning" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow k="changed" v={String(s.changed)} />
      <VizStatRow k="ingredient lookups" v={s.lookups} />
      <VizStatRow
        k="result"
        v={s.result.length ? `[${s.result.map((node) => s.labels[node]).join(', ')}]` : '∅'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-15-find-all-possible-recipes-from-given-supplies';
export const approachId = 'fixed-point-availability-scan';

export const simulator: AlternativeSimulator = {
  time: 'O(R·(R + I))',
  space: 'O(R + S)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ScanState | undefined;
    return { ok: true, label: `made ${s ? s.result.length : 0}` };
  },
};
