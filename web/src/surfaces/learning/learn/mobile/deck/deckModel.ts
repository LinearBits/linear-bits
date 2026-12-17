/**
 * Builds the swipe deck for a category (topic). Each problem becomes a small
 * run of learning cards — a memorize (Scene Book still) or read card — and
 * every problem's code rebuild is collected into one assembly phase at the end
 * of the deck, so the learner studies everything first and then reassembles
 * from memory.
 */
import { loadPlugin } from '@/core/registry';
import type { CodePiece, PluginCode, ProblemPlugin } from '@/core/types';
import { resolveCodePieces, MIN_REASSEMBLE_PIECES } from '@/lib/code';
import type { ReadConcept } from '@/components/shared/ConceptText';
import { problemContentIdForItem } from '@/content/catalog';
import { lessonFromBody } from '@/content/lessonBody';
import type { LessonDef } from '@/content/lessons/types';
import { isPublicOfflineLessonItem, loadOfflineLesson } from '@/content/offlineLessonSnapshot';
import type { Item, Topic } from '@/content/types';
import {
  pullContentProblem,
  pullProblemSolutions,
  type ProblemSolutionsView,
} from '@/platform/api/contentApi';
import { loadContentItemResult } from '@/platform/api/contentBodyCache';
import { isTextOnlyCourse } from '@/lib/canvas/conceptCourse';
import { resolveSceneBookProblemId } from '@/surfaces/learning/learn/scenes/sceneBookIndex';
import {
  preferredVariantIndex,
  problemMetadataVariants,
  solutionCodeVariants,
} from '@/domain/learn/codeVariants';
import { DEFAULT_PROGRAMMING_LANGUAGE, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import {
  filterRunnerVerifiedVariants,
  runnerVariantSupportReady,
} from '@/lib/run/verifiedLanguages';
import {
  buildDataStructureImageQuiz,
  dataStructureImageQuizItem,
  isDataStructureImageQuizItemId,
} from './dsImageQuiz';

interface BaseCard {
  /** Stable key within the deck. */
  key: string;
}

/** Text-only concept card (lessons and recall-first courses): prose + code. */
interface ReadCard extends BaseCard {
  kind: 'read';
}
/** Memory-scene opener: the problem as a picture, not an animation. */
export interface MemorizeCard extends BaseCard {
  kind: 'memorize';
  /** Scene Book spread id when the book covers this problem. */
  sceneEntryId?: string;
}
/** Cabin memory still → which data structure MCQ. */
export interface ImageQuizCard extends BaseCard {
  kind: 'image-quiz';
  imageUrl: string;
  prompt: string;
  choices: readonly { label: string; correct: boolean }[];
  explain: string;
  /** 1-based position within this category's image quiz. */
  qIndex: number;
  qCount: number;
}
export interface ReassembleCard extends BaseCard {
  kind: 'reassemble';
  pieces: CodePiece[];
}

type MobileCard = ReadCard | MemorizeCard | ImageQuizCard | ReassembleCard;

/** One problem's worth of cards, plus the resolved metadata the cards render. */
export interface ProblemBlock {
  item: Item;
  /** Absent for lesson (reading) blocks, which carry `concept` instead. */
  plugin?: ProblemPlugin;
  /** Lesson-derived concept body for read cards without a plugin. */
  concept?: ReadConcept;
  /** First language port of the solution, if the plugin/lesson ships code. */
  code?: PluginCode;
  tags: string[];
  pattern?: string;
  cards: MobileCard[];
  quizCount: number;
  /** 'learn' blocks deal memorize/read; 'assembly' blocks deal one rebuild. */
  phase: 'learn' | 'assembly';
}

export interface MobileDeck {
  topic: Topic;
  /** Learning phase: problem memory blocks plus the cabin image quiz. */
  blocks: ProblemBlock[];
  /**
   * Final assembly phase: one single-card rebuild block per problem that ships
   * enough code pieces, dealt after every learning block.
   */
  assembly: ProblemBlock[];
  /** Total quiz questions across the whole category. */
  totalQuiz: number;
}

const PATTERN_TAGS = new Set([
  'bfs',
  'dfs',
  'backtracking',
  'dynamic-programming',
  'dp',
  'binary-search',
  'two-pointers',
  'sliding-window',
  'union-find',
  'topological-sort',
  'dijkstra',
  'greedy',
  'heap',
  'priority-queue',
  'sorting',
  'recursion',
  'memoization',
  'graph',
  'tree',
  'trie',
  'monotonic-stack',
]);

function prettyTag(tag: string): string {
  return tag.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function patternFor(tags: string[]): string | undefined {
  const hit = tags.find((t) => PATTERN_TAGS.has(t));
  return hit ? prettyTag(hit) : undefined;
}

interface BuiltBlock {
  block: ProblemBlock;
  reassemble: ReassembleCard | null;
}

/** Map an authored lesson body onto the read card's concept shape. */
function conceptFromLesson(lesson: LessonDef): ReadConcept {
  const walkthrough: { title?: string; caption?: string }[] = [];
  const keyPoints: string[] = [];
  let memorize: string | undefined;
  for (const block of lesson.blocks) {
    if (block.kind === 'prose') {
      walkthrough.push({ caption: block.text });
    } else if (block.kind === 'steps') {
      for (const step of block.steps) {
        walkthrough.push({ ...(step.title ? { title: step.title } : {}), caption: step.caption });
      }
    } else if (block.kind === 'list') {
      for (const entry of block.items) walkthrough.push({ caption: entry });
    } else if (block.kind === 'keyPoints') {
      keyPoints.push(...block.points);
    } else if (block.kind === 'callout' && block.tone === 'remember' && !memorize) {
      memorize = block.title ? `${block.title} — ${block.text}` : block.text;
    }
  }
  return {
    ...(lesson.summary ? { visual: lesson.summary } : {}),
    ...(memorize ? { memorize } : {}),
    ...(keyPoints.length > 0 ? { keyPoints } : {}),
    ...(walkthrough.length > 0 ? { walkthrough } : {}),
  };
}

/**
 * The lesson behind a reading item. The catalog never carries lesson bodies, so
 * the per-item read — gated by the server's paywall like the studio's — is the
 * source; the public offline snapshot covers only an unreachable server.
 */
async function lessonFor(item: Item): Promise<LessonDef | null> {
  const lessonId = item.lessonId ?? item.id;
  const fromBody = (body: unknown) =>
    lessonFromBody(lessonId, item.title, item.summary, item.estimatedMinutes, body);
  if (item.lessonBody != null && item.locked !== true) return fromBody(item.lessonBody);
  if (item.kind !== 'reading') return null;
  const result = await loadContentItemResult(item.id);
  if (result.ok)
    return result.data && !result.data.locked ? fromBody(result.data.lessonBody) : null;
  if ((result.status === 0 || result.status >= 500) && isPublicOfflineLessonItem(item.id)) {
    return loadOfflineLesson(item.id, lessonId);
  }
  return null;
}

/** A reading lesson as a deck block: read card + rebuild from its code sample. */
async function lessonBlockFor(item: Item): Promise<BuiltBlock | null> {
  const lesson = await lessonFor(item);
  if (!lesson) return null;
  const codeBlock = lesson.blocks.find(
    (block): block is Extract<LessonDef['blocks'][number], { kind: 'code' }> =>
      block.kind === 'code',
  );
  const code: PluginCode | undefined = codeBlock
    ? { text: codeBlock.code, lang: codeBlock.lang, file: `${lesson.id}.${codeBlock.lang}` }
    : undefined;
  const pieces = code?.text ? resolveCodePieces(code.text, undefined) : null;
  const reassemble: ReassembleCard | null =
    pieces && pieces.length >= MIN_REASSEMBLE_PIECES
      ? { kind: 'reassemble', key: `${item.id}:asm`, pieces }
      : null;
  return {
    block: {
      item,
      concept: conceptFromLesson(lesson),
      ...(code !== undefined ? { code } : {}),
      tags: item.tags ?? [],
      cards: [{ kind: 'read', key: `${item.id}:read` }],
      quizCount: 0,
      phase: 'learn',
    },
    reassemble,
  };
}

async function blockFor(
  item: Item,
  textOnly: boolean,
  programmingLanguage: ProgrammingLanguage,
  signedIn = false,
): Promise<BuiltBlock | null> {
  const problemId = problemContentIdForItem(item);
  // A problem's plugin chunk and its solutions are independent: fetch them side
  // by side. Other kinds wait for the plugin so a lesson never pulls content.
  const contentPull = item.kind === 'problem' ? pullContentProblem(problemId, item.id) : null;
  // Observed now so a rejection is not "unhandled" while the plugin loads; the
  // await below still rethrows it.
  contentPull?.catch(() => {});
  // Runner support is sharded and loads on demand; the filter below default-denies
  // until this item's shard has arrived. It never rejects.
  const runnerSupport = runnerVariantSupportReady(item.id);
  const plugin = await loadPlugin(problemId);
  // Reading lessons ship no plugin — deal them as read cards so the mobile
  // surface never has to bounce a lesson out to the studio.
  if (!plugin) return lessonBlockFor(item);
  const fromApi = await (contentPull ?? pullContentProblem(problemId, item.id));
  let sourceRows = problemMetadataVariants(fromApi);
  // Guests record nothing on `/solutions`, so when `/problems/{id}` omits
  // `solutions` and carries non-secret `solutionMeta`, guests resolve full code.
  // Signed-in learners keep metadata only until explicit consent on Read/Rebuild.
  if (
    !signedIn &&
    fromApi != null &&
    fromApi.locked !== true &&
    (fromApi.solutions?.length ?? 0) === 0 &&
    (fromApi.solutionMeta?.length ?? 0) > 0
  ) {
    const live = await pullProblemSolutions(problemId, item.id);
    if (live.ok && live.data && !live.data.locked) {
      sourceRows = live.data.solutions;
    }
  }
  const liveCode = solutionCodeVariants(sourceRows);
  await runnerSupport;
  const availableCode = filterRunnerVerifiedVariants(item.id, liveCode);
  const code = availableCode[preferredVariantIndex(availableCode, programmingLanguage)];
  const pieces = code?.text ? resolveCodePieces(code.text) : null;
  const tags = item.tags ?? [];

  // Recall-first (text-only) courses lead with a plain-text concept card;
  // algorithm and design problems open on their Scene Book memory room.
  const cards: MobileCard[] = [];
  if (textOnly) {
    cards.push({ kind: 'read', key: `${item.id}:read` });
  } else {
    const sceneEntryId =
      resolveSceneBookProblemId(item.id) ?? resolveSceneBookProblemId(item.pluginId);
    cards.push({
      kind: 'memorize',
      key: `${item.id}:scene`,
      ...(sceneEntryId !== undefined ? { sceneEntryId } : {}),
    });
  }

  const reassemble: ReassembleCard | null =
    pieces && pieces.length >= MIN_REASSEMBLE_PIECES
      ? { kind: 'reassemble', key: `${item.id}:asm`, pieces }
      : signedIn && code !== undefined && !code.text
        ? { kind: 'reassemble', key: `${item.id}:asm`, pieces: [] }
        : null;

  const pattern = patternFor(tags);

  return {
    block: {
      item,
      plugin,
      ...(code !== undefined ? { code } : {}),
      tags,
      ...(pattern !== undefined ? { pattern } : {}),
      cards,
      quizCount: 0,
      phase: 'learn',
    },
    reassemble,
  };
}

/** The trailing rebuild stage for a problem, sharing the learn block's metadata. */
function assemblyBlockFor(block: ProblemBlock, card: ReassembleCard): ProblemBlock {
  return { ...block, cards: [card], quizCount: 0, phase: 'assembly' };
}

/** Prepended learn block: cabin memory stills as data-structure recognition MCQs. */
function dataStructureImageQuizBlock(topic: Topic): ProblemBlock | null {
  const questions = buildDataStructureImageQuiz(topic.courseId, topic.title);
  if (questions.length === 0) return null;
  const item = dataStructureImageQuizItem(topic.courseId, topic.title, topic.id);
  const cards: ImageQuizCard[] = questions.map((question, i) => ({
    kind: 'image-quiz',
    key: `${item.id}:q${i}`,
    imageUrl: question.imageUrl,
    prompt: question.prompt,
    choices: question.choices,
    explain: question.explain,
    qIndex: i + 1,
    qCount: questions.length,
  }));
  return {
    item,
    tags: [],
    cards,
    quizCount: cards.length,
    phase: 'learn',
  };
}

export const DECK_LOAD_CONCURRENCY = 4;

export async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index] as T, index);
    }
  };
  const pool = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: pool }, () => worker()));
  return results;
}

/** Resolve the matching solution variant after a signed-in `/solutions` reveal. */
export function resolveDeckSolutionCode(
  view: ProblemSolutionsView | null,
  itemId: string,
  preferredLang: ProgrammingLanguage,
  targetFile?: string,
): PluginCode | undefined {
  if (!view || view.locked) return undefined;
  const live = solutionCodeVariants(view.solutions);
  const verified = filterRunnerVerifiedVariants(itemId, live);
  const pool = verified.length > 0 ? verified : live;
  if (targetFile) {
    const byFile = pool.find((variant) => variant.file === targetFile);
    if (byFile) return byFile;
  }
  return pool[preferredVariantIndex(pool, preferredLang)];
}

export async function buildDeck(
  topic: Topic,
  programmingLanguage: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
  options: {
    signal?: AbortSignal;
    /** Items the caller will never deal (practice-locked): not loaded at all. */
    skipItem?: (item: Item) => boolean;
    /** Signed-in learners withhold solution code until explicit card reveal. */
    signedIn?: boolean;
  } = {},
): Promise<MobileDeck> {
  const { signal, skipItem, signedIn = false } = options;
  const textOnly = isTextOnlyCourse(topic.courseId);
  // One unloadable problem (offline chunk 404, hard content-API error) drops
  // that block only — never the whole topic.
  const items = skipItem ? topic.items.filter((item) => !skipItem(item)) : topic.items;
  const built = await mapPool(
    items,
    DECK_LOAD_CONCURRENCY,
    (item) =>
      blockFor(item, textOnly, programmingLanguage, signedIn).catch((err) => {
        console.warn('[mobile-deck] skipping problem that failed to load', item.id, err);
        return null;
      }),
    signal,
  );
  const present = built.filter((b): b is BuiltBlock => b != null);
  const imageQuiz = dataStructureImageQuizBlock(topic);
  const blocks = imageQuiz
    ? [imageQuiz, ...present.map((b) => b.block)]
    : present.map((b) => b.block);
  const assembly = present
    .filter((b): b is BuiltBlock & { reassemble: ReassembleCard } => b.reassemble != null)
    .map((b) => assemblyBlockFor(b.block, b.reassemble));
  const totalQuiz = blocks.reduce((n, b) => n + b.quizCount, 0);
  return { topic, blocks, assembly, totalQuiz };
}

/** Lightweight stats for browse cards — avoids re-rendering full deck UIs. */
export interface DeckSummary {
  problems: number;
  totalQuiz: number;
  withReassemble: number;
}

export async function deckSummary(topic: Topic): Promise<DeckSummary> {
  const deck = await buildDeck(topic);
  return {
    problems: deck.blocks.filter((block) => !isDataStructureImageQuizItemId(block.item.id)).length,
    totalQuiz: deck.totalQuiz,
    withReassemble: deck.assembly.length,
  };
}
