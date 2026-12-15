/**
 * Generates the Java and Python Build steps of every bundled depth room.
 *
 * Depth rooms (src/surfaces/learning/learn/memory-room/local*DepthRooms*.ts) author their
 * Build steps in Go, while most learners read the reference solution in Java
 * (or Python, with Pro). For each room and each of those languages this derives
 * the steps from the problem's own reference solution in that language — the
 * plugin code the content API serves — via depthRoomLanguageSteps.mts, and
 * emits a room only when every step passes `checkLanguageSteps`. The Build rung
 * shows the learner's language when its room is here, and the labelled Go
 * steps otherwise.
 *
 * Output: src/content/_generated/depthRoomLanguageSteps.ts (lazy shard loaders
 * and the coverage line) and depthRoomLanguageSteps/shard<N>.ts, keyed by room
 * id, then content id (aliased problems can share a room but not a solution),
 * then language, then fact id.
 *
 * Run: `npm run build-depth-room-language-steps` (check: `--check`). Pass
 * `--report` to list why each room fell back.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { loadRunnerCompatibilityPlugins } from '../runnerCompatibilityCorpus.mts';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { SCENE_BOOK_PROBLEM_ALIASES } from '@/content/sceneBookProblemAliases';
import { codeVariants, type CodeVariant } from '@/domain/learn/codeVariants';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { buildMemoryRoomSceneSpec } from '@/surfaces/learning/learn/memory-room/decoder/roomDecodeRegistry';
import {
  localAuthorBeastDepthRoom,
  localProblemSecondSolutionRoom,
  withAuthorBeastDepthScene,
} from '@/surfaces/learning/learn/memory-room/localAuthorBeastDepthRooms';
import { COURSE_DEPTH_PLUGIN_ALIASES } from '@/surfaces/learning/learn/memory-room/localCourseDepthInventory';
import { LOCAL_DEPTH_ROOM_ALIASES } from '@/surfaces/learning/learn/memory-room/localDepthRoomAliases';
import {
  buildStepLanguage,
  memoryRoomDepthLadder,
} from '@/surfaces/learning/learn/memory-room/study/depthLadder';
import {
  DEPTH_ROOM_STEP_SHARD_COUNT,
  depthRoomStepShard,
  type StepLanguage,
} from '@/surfaces/learning/learn/memory-room/study/languageStepCheck';
import { pickComparableVariant } from '@/surfaces/learning/learn/memory-room/study/memoryRoomSolutions';
import {
  renderDepthRoomLanguageStepFiles,
  translateRoomSteps,
  type DepthRoomStepEntries,
  type RoomStepInput,
} from './depthRoomLanguageSteps.mts';

const LANGUAGES: readonly StepLanguage[] = ['java', 'python'];

const here = dirname(fileURLToPath(import.meta.url));
// The override exists for the check-gate test, which drifts a copy rather
// than the committed artifact.
const outDir =
  process.env.DEPTH_ROOM_LANGUAGE_STEPS_OUT ??
  join(here, '..', '..', 'src', 'content', '_generated');

const { check, report } = parseArgs(process.argv.slice(2), ['--check', '--report']);

const plugins = await loadRunnerCompatibilityPlugins();
const pluginById = new Map(plugins.map((plugin) => [String(plugin.meta.id), plugin]));

type Door = Readonly<{ itemId: string; pluginId?: string }>;
const doors: Door[] = [];
for (const item of authoringCatalog.items) {
  doors.push({ itemId: item.id, ...(item.pluginId ? { pluginId: item.pluginId } : {}) });
}
for (const id of pluginById.keys()) doors.push({ itemId: id, pluginId: id });
for (const id of [
  ...Object.keys(LOCAL_DEPTH_ROOM_ALIASES),
  ...Object.values(LOCAL_DEPTH_ROOM_ALIASES),
  ...Object.keys(SCENE_BOOK_PROBLEM_ALIASES),
  ...Object.values(SCENE_BOOK_PROBLEM_ALIASES),
  ...Object.keys(COURSE_DEPTH_PLUGIN_ALIASES),
]) {
  doors.push({ itemId: id });
}

type RoomPlan = {
  roomId: string;
  previewId: string;
  approachId?: string;
  contentIds: Set<string>;
};

/** Every bundled depth room a door can open, with the solutions its doors load. */
const rooms = new Map<string, RoomPlan>();
for (const door of doors) {
  const contentId = problemContentIdForItem({
    id: door.itemId,
    ...(door.pluginId ? { pluginId: door.pluginId } : {}),
  });
  // The room view tries the item first, then its plugin (useMemoryRoomView).
  const primary = localAuthorBeastDepthRoom(door.itemId, door.itemId)
    ? door.itemId
    : (door.pluginId ?? door.itemId);
  const found = [
    {
      room: localAuthorBeastDepthRoom(primary, primary),
      previewId: primary,
      approachId: undefined,
    },
    ...[door.itemId, door.pluginId].flatMap((id) => {
      const room = id ? localProblemSecondSolutionRoom(id, id) : null;
      return room && id ? [{ room, previewId: id, approachId: room.approachId }] : [];
    }),
  ];
  for (const { room, previewId, approachId } of found) {
    if (!room) continue;
    const plan = rooms.get(room.id) ?? {
      roomId: room.id,
      previewId,
      ...(approachId ? { approachId } : {}),
      contentIds: new Set<string>(),
    };
    plan.contentIds.add(contentId);
    rooms.set(room.id, plan);
  }
}

function referenceFor(
  variants: readonly CodeVariant[],
  language: string,
  approachId: string | undefined,
): string | null {
  const variant = pickComparableVariant(variants, language, approachId);
  return variant && (variant.lang ?? '').toLowerCase() === language ? variant.text : null;
}

const entries: DepthRoomStepEntries = {};
type Outcome = 'full' | 'partial' | 'fallback';
const outcomes: Record<StepLanguage, Record<Outcome, number>> = {
  java: { full: 0, partial: 0, fallback: 0 },
  python: { full: 0, partial: 0, fallback: 0 },
};
const reasons: string[] = [];
let goRooms = 0;

for (const plan of [...rooms.values()].sort((a, b) => a.roomId.localeCompare(b.roomId))) {
  const base = buildMemoryRoomSceneSpec({
    key: `depth/${plan.previewId}`,
    assetPath: `depth/${plan.previewId}`,
    title: plan.previewId,
    roomName: plan.previewId,
    kindLabel: 'Problem room',
    encoding: 'Problem-specific inference',
  });
  const scene = withAuthorBeastDepthScene(
    base,
    plan.previewId,
    plan.approachId ? plan.roomId : undefined,
  );
  const ladder = memoryRoomDepthLadder(scene);
  if (buildStepLanguage(ladder, scene.cueCodeLanguage) !== 'go') continue;
  goRooms += 1;
  const steps: RoomStepInput[] = ladder.steps.flatMap((step) =>
    step.snippet ? [{ factId: step.fact.id, goSnippet: step.snippet }] : [],
  );
  for (const language of LANGUAGES) {
    let emitted = 0;
    let aligned = 0;
    for (const contentId of [...plan.contentIds].sort()) {
      const plugin = pluginById.get(contentId);
      const variants = plugin ? codeVariants(plugin) : [];
      const goReference = referenceFor(variants, 'go', plan.approachId);
      const targetReference = referenceFor(variants, language, plan.approachId);
      if (!goReference || !targetReference) {
        reasons.push(`${language} ${plan.roomId} (${contentId}): no ${language} reference`);
        continue;
      }
      const result = translateRoomSteps({ steps, goReference, targetReference, language });
      aligned = Math.max(aligned, result.aligned);
      if (!result.ok) {
        reasons.push(`${language} ${plan.roomId} (${contentId}): ${result.reason}`);
        const step = result.issues?.[0]?.step;
        const shown = step == null ? undefined : Object.values(result.snippets ?? {})[step];
        if (shown) reasons.push(shown.replace(/^/gm, '    | '));
        continue;
      }
      emitted += 1;
      const room = (entries[plan.roomId] ??= {});
      const content = (room[contentId] ??= {});
      content[language] = result.snippets;
    }
    const outcome: Outcome =
      emitted === plan.contentIds.size ? 'full' : emitted || aligned ? 'partial' : 'fallback';
    outcomes[language][outcome] += 1;
  }
}

const coverage = LANGUAGES.map(
  (language) =>
    `${language}: ${outcomes[language].full} full / ${outcomes[language].partial} partial / ` +
    `${outcomes[language].fallback} fallback of ${goRooms} Go-step rooms`,
).join('; ');

const files = renderDepthRoomLanguageStepFiles(entries, {
  shardCount: DEPTH_ROOM_STEP_SHARD_COUNT,
  shardOf: depthRoomStepShard,
  coverage,
});

if (report) for (const line of reasons) console.log(line);

emit(
  files.map(([name, body]) => [join(outDir, name), body] as const),
  {
    check,
    runCommand: 'build-depth-room-language-steps',
    summary: `${check ? '✓ depth room language steps up to date' : '✓ wrote depth room language steps'} — ${coverage}.`,
  },
);
