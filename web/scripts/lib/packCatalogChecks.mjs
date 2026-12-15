import { isDeepStrictEqual } from 'node:util';

// Build-time checks for course-pack catalogs. They mirror what the Pad API
// validates when it applies the catalog at startup
// (backend/internal/domains/learning/content/extension_catalog_validate.go), so a bad pack
// release fails here instead of stopping the API from starting.

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const PACK_LESSON_BLOCK_KINDS = new Set([
  'heading',
  'prose',
  'callout',
  'code',
  'list',
  'steps',
  'keyPoints',
  'divider',
  'image',
  'table',
]);

function fail(packId, message) {
  throw new Error(`Pack ${packId}: ${message}`);
}

function checkId(packId, kind, id, title, legacyId) {
  const prefix = `ext-${packId}-`;
  const inScope =
    typeof id === 'string' &&
    (id.startsWith(prefix) ||
      (legacyId &&
        (id === legacyId || id.startsWith(`${legacyId}-`) || id.startsWith(`${packId}-`))));
  if (!inScope || id.length > 200 || !ID.test(id))
    fail(
      packId,
      `${kind} ID "${id}" must start with "${prefix}" and use lowercase words joined by single hyphens`,
    );
  if (typeof title !== 'string' || !title.trim()) fail(packId, `${kind} ${id} needs a title`);
}

function checkLesson(packId, lesson, legacyId) {
  checkId(packId, 'lesson', lesson.id, lesson.title, legacyId);
  if (typeof lesson.contentVersion !== 'string' || !lesson.contentVersion.trim())
    fail(packId, `lesson ${lesson.id} needs a contentVersion`);
  if (
    lesson.estimatedMinutes !== undefined &&
    !(
      Number.isInteger(lesson.estimatedMinutes) &&
      lesson.estimatedMinutes >= 1 &&
      lesson.estimatedMinutes <= 600
    )
  )
    fail(packId, `lesson ${lesson.id} estimatedMinutes must be a whole number from 1 to 600`);
  if (!Array.isArray(lesson.blocks) || !lesson.blocks.length)
    fail(packId, `lesson ${lesson.id} needs at least one block`);
  for (const block of lesson.blocks) {
    if (typeof block?.kind !== 'string' || !PACK_LESSON_BLOCK_KINDS.has(block.kind))
      fail(packId, `lesson ${lesson.id} has unsupported block ${String(block?.kind)}`);
  }
}

function checkCheckpoint(packId, checkpoint, legacyId) {
  checkId(packId, 'checkpoint', checkpoint.id, checkpoint.title, legacyId);
  if (typeof checkpoint.contentVersion !== 'string' || !checkpoint.contentVersion.trim())
    fail(packId, `checkpoint ${checkpoint.id} needs a contentVersion`);
  if (!Array.isArray(checkpoint.questions) || !checkpoint.questions.length)
    fail(packId, `checkpoint ${checkpoint.id} needs at least one question`);
  const questionIds = new Set();
  for (const question of checkpoint.questions) {
    const where = `checkpoint ${checkpoint.id} question ${question.id}`;
    if (typeof question.id !== 'string' || !question.id.trim() || questionIds.has(question.id))
      fail(packId, `${where} needs a unique ID`);
    questionIds.add(question.id);
    if (typeof question.prompt !== 'string' || !question.prompt.trim())
      fail(packId, `${where} needs a prompt`);
    const choices = Array.isArray(question.choices) ? question.choices : [];
    if (choices.length < 2) fail(packId, `${where} needs at least two choices`);
    if (choices.filter((choice) => choice.correct === true).length !== 1)
      fail(packId, `${where} needs exactly one correct choice`);
    const choiceIds = new Set(choices.map((choice) => choice.id));
    if (
      choiceIds.size !== choices.length ||
      [...choiceIds].some((id) => typeof id !== 'string' || !id.trim())
    )
      fail(packId, `${where} needs unique choice IDs`);
  }
}

/** Every prerequisite names another item of the same pack, and none form a cycle. */
function checkPrereqs(packId, items) {
  const prereqs = new Map(items.map((item) => [item.id, item.prereqs ?? []]));
  for (const [id, required] of prereqs) {
    for (const prereq of required) {
      if (prereq === id || !prereqs.has(prereq))
        fail(packId, `item ${id} has prerequisite ${prereq} outside the pack`);
    }
  }
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === 'visiting')
      fail(packId, `prerequisite cycle: ${[...path, id].join(' -> ')}`);
    if (state.get(id) === 'done') return;
    state.set(id, 'visiting');
    for (const prereq of prereqs.get(id)) visit(prereq, [...path, id]);
    state.set(id, 'done');
  };
  for (const id of prereqs.keys()) visit(id, []);
}

/**
 * Checks one pack's catalog entry (the shape build-pack-catalog emits).
 * @param {{ id: string, courses: any[] }} pack
 * @param {string} [legacyId]
 */
export function checkPackCatalogEntry(pack, legacyId) {
  const packId = pack.id;
  if (legacyId && (pack.courses.length !== 1 || pack.courses[0].id !== legacyId))
    fail(packId, `expected one course with published ID ${legacyId}`);
  const seen = new Set();
  const claim = (kind, id) => {
    if (seen.has(id)) fail(packId, `${kind} ID ${id} is used twice`);
    seen.add(id);
  };
  const items = [];
  for (const course of pack.courses) {
    checkId(packId, 'course', course.id, course.title, legacyId);
    claim('course', course.id);
    for (const topic of course.topics) {
      checkId(packId, 'topic', topic.id, topic.title, legacyId);
      claim('topic', topic.id);
      for (const lesson of topic.lessons ?? []) {
        checkLesson(packId, lesson, legacyId);
        claim('item', lesson.id);
        items.push(lesson);
      }
      for (const problem of topic.problems ?? []) {
        claim('item', problem.id);
        items.push(problem);
      }
      for (const checkpoint of topic.checkpoints ?? []) {
        checkCheckpoint(packId, checkpoint, legacyId);
        claim('item', checkpoint.id);
        items.push(checkpoint);
      }
    }
  }
  checkPrereqs(packId, items);
}

/** Pack "foo" owns ext-foo-*, which would include pack "foo-bar"'s IDs. */
export function checkPackIdsDisjoint(packIds) {
  for (const a of packIds) {
    for (const b of packIds) {
      if (b.startsWith(`${a}-`))
        throw new Error(`Packs ${a} and ${b} overlap: ext-${a}- is a prefix of ext-${b}-`);
    }
  }
}

/**
 * A checkpoint's answers are graded and recorded under its contentVersion, so
 * changing its questions without a new version is refused by the API at
 * startup. Compare against the previously committed catalog.
 */
export function checkCheckpointVersions(previousPacks, packs) {
  const previous = new Map();
  for (const pack of previousPacks ?? []) {
    for (const course of pack.courses ?? []) {
      for (const topic of course.topics ?? []) {
        for (const checkpoint of topic.checkpoints ?? []) previous.set(checkpoint.id, checkpoint);
      }
    }
  }
  for (const pack of packs) {
    for (const course of pack.courses) {
      for (const topic of course.topics) {
        for (const checkpoint of topic.checkpoints ?? []) {
          const before = previous.get(checkpoint.id);
          if (
            before &&
            before.contentVersion === checkpoint.contentVersion &&
            !isDeepStrictEqual(
              JSON.parse(JSON.stringify(before.questions ?? [])),
              JSON.parse(JSON.stringify(checkpoint.questions ?? [])),
            )
          )
            fail(
              pack.id,
              `checkpoint ${checkpoint.id} changed its questions but kept contentVersion ${checkpoint.contentVersion}; bump it`,
            );
        }
      }
    }
  }
}
