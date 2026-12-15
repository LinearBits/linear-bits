/**
 * Scene Book authoring source (TS volumes) → backend embedded JSON.
 *
 *   Run:   `npm run export-scene-book`    -> writes internal/learning/scene_book.json
 *   Check: `npm run check-scene-book`     -> fails (exit 1) if the JSON is stale
 *
 * Payloads leave the public JS chunk and are served by `GET /api/learn/scenes`
 * so admin retirements apply. The `scenes` release flag is the kill switch;
 * plates are not entitlement-gated. Memory Rooms stay behind `problem_scenes`.
 *
 * The volumes under src/surfaces/learning/learn/scenes/{volumes,problems} stay in this repo
 * as the authoring source — they are imported by THIS script only, never by app
 * code, so Vite no longer pulls them into any client chunk.
 *
 * Painted plates stay on the public CDN and are addressed by URL, so this gate
 * withholds discovery and every word of prose, not the raster images themselves.
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import { ASSETS_PROD_BASE } from '@linearbits/shared/assets';
import { SCENE_BOOK_TOPICS } from '@/surfaces/learning/learn/scenes/sceneBookData';
import removedIllustrations from '@/content/removedIllustrations.json';
import type {
  SceneArt,
  SceneBookEntry,
  SceneBookTopic,
} from '@/surfaces/learning/learn/scenes/sceneBookTypes';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, '..', 'backend');
const outPath = join(backendRoot, 'internal/domains/learning/learning/scene_book.json');
const SCENE_BOOK_SCHEMA_VERSION = 1;
const removedSamplesByProblem = new Map<string, number>();
const removedSampleKeys = new Set<string>();
for (const { problemId, sceneId } of removedIllustrations.samples) {
  removedSamplesByProblem.set(problemId, (removedSamplesByProblem.get(problemId) ?? 0) + 1);
  removedSampleKeys.add(problemId + ':' + sceneId);
}

/**
 * Drops `undefined` so the emitted JSON is byte-stable: an optional field that
 * is absent and one explicitly set to undefined must not produce different
 * output, or `--check` reports drift on an unchanged book.
 */
function compact<T extends Record<string, unknown>>(value: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    if (val !== undefined) out[key] = val;
  }
  return out as T;
}

/**
 * Pin painted plates to the production CDN origin.
 *
 * `catalogAssetUrl` resolves against `VITE_ASSETS_URL`, which vite-node reads
 * from the exporting machine's shell — and `.env.example` documents setting it
 * to a localhost server for exactly the asset-authoring work these plates come
 * from. The book is embedded in the Go binary and served to every reader, so an
 * origin captured here would ship `http://localhost:4390` plates to every
 * subscriber (and be blocked as mixed content on https). It also made
 * `check-scene-book` report a false "stale" and invite the author to overwrite
 * a correct artifact.
 */
function serializeArt(art: SceneArt): SceneArt {
  if (art.kind !== 'image') return art;
  if (art.src.startsWith('/assets/scene-book/')) return art;
  return {
    ...art,
    src: `${ASSETS_PROD_BASE}${art.src.replace(/^https?:\/\/[^/]+/, '')}`,
  };
}

function serializeEntry(entry: SceneBookEntry) {
  return compact({
    problem: compact({
      id: entry.problem.id,
      family: entry.problem.family,
      title: entry.problem.title,
      invariant: entry.problem.invariant,
      steps: [...entry.problem.steps],
      mnemonic: entry.problem.mnemonic,
      pitfall: entry.problem.pitfall,
      edgeCases: [...entry.problem.edgeCases],
      timeComplexity: entry.problem.timeComplexity,
      spaceComplexity: entry.problem.spaceComplexity,
      studioItemId: entry.problem.studioItemId,
      uncataloged: entry.problem.uncataloged,
    }),
    eyebrow: entry.eyebrow,
    method: entry.method,
    accent: entry.accent,
    requiredMotifIds: [...entry.requiredMotifIds],
    samples: entry.samples.map((sample) =>
      compact({
        id: sample.id,
        title: sample.title,
        trigger: sample.trigger,
        story: sample.story,
        // Discriminated union: painted plates carry a CDN src, drawn plates a
        // plain-data spec. Both are JSON already — no functions, no JSX.
        art: serializeArt(sample.art),
        motifIds: [...sample.motifIds],
      }),
    ),
  });
}

function serializeTopic(topic: SceneBookTopic) {
  return {
    id: topic.id,
    title: topic.title,
    blurb: topic.blurb,
    entries: topic.entries.map(serializeEntry),
  };
}

function build(): string {
  const topics = SCENE_BOOK_TOPICS.map(serializeTopic);
  const sourceDigest = createHash('sha256').update(JSON.stringify(topics)).digest('hex');
  const sceneCount = topics.reduce((sum, topic) => sum + topic.entries.length, 0);
  return (
    JSON.stringify(
      {
        schemaVersion: SCENE_BOOK_SCHEMA_VERSION,
        sourceDigest,
        topicCount: topics.length,
        sceneCount,
        topics,
      },
      null,
      2,
    ) + '\n'
  );
}

/**
 * Guards the two ways this export can silently ship a broken book: a topic with
 * no spreads (a volume that failed to aggregate) and duplicate problem ids
 * (which would make deep links land on whichever spread sorted first).
 */
function validate(): void {
  if (SCENE_BOOK_TOPICS.length === 0) throw new Error('scene book has no topics');
  const seenTopics = new Set<string>();
  const seenProblems = new Map<string, string>();
  for (const topic of SCENE_BOOK_TOPICS) {
    const topicId = topic.id.trim();
    if (!topicId) throw new Error('scene book has a topic without an id');
    if (seenTopics.has(topicId)) throw new Error(`duplicate scene topic id "${topicId}"`);
    seenTopics.add(topicId);
    if (topic.entries.length === 0) {
      throw new Error(`scene topic "${topicId}" has no entries`);
    }
    for (const entry of topic.entries) {
      const id = entry.problem.id.trim();
      if (!id) throw new Error(`scene topic "${topicId}" has an entry with no problem id`);
      const prior = seenProblems.get(id);
      if (prior) {
        throw new Error(`duplicate scene problem id "${id}" in "${prior}" and "${topicId}"`);
      }
      seenProblems.set(id, topicId);
      const expectedSamples = 3 - (removedSamplesByProblem.get(id) ?? 0);
      if (entry.samples.length !== expectedSamples) {
        throw new Error(
          'scene "' +
            id +
            '" has ' +
            entry.samples.length +
            ' samples, expected ' +
            expectedSamples +
            ' after selected removals',
        );
      }
      const sampleIds = new Set<string>();
      for (const sample of entry.samples) {
        const sampleId = sample.id.trim();
        if (removedSampleKeys.has(id + ':' + sampleId)) {
          throw new Error(
            'selected illustration remains in authoring source: ' + id + ':' + sampleId,
          );
        }
        if (!sampleId || sampleIds.has(sampleId)) {
          throw new Error(`scene "${id}" has a blank or duplicate sample id`);
        }
        sampleIds.add(sampleId);
      }
    }
  }
  for (const problemId of removedSamplesByProblem.keys()) {
    if (!seenProblems.has(problemId)) {
      throw new Error('selected scene problem missing from authoring source: ' + problemId);
    }
  }
}

function main(): void {
  const { check } = parseArgs(process.argv.slice(2), ['--check']);
  validate();
  const next = build();
  const spreads = SCENE_BOOK_TOPICS.reduce((sum, t) => sum + t.entries.length, 0);

  emit([[outPath, next]], {
    check,
    staleMessage: () => 'scene_book.json is stale. Run `npm run export-scene-book` and commit it.',
    summary: check
      ? 'scene_book.json is up to date.'
      : `Wrote ${outPath} (${SCENE_BOOK_TOPICS.length} topics, ${spreads} scenes)`,
  });
}

main();
