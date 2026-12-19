import type {
  AdminTechSkill,
  AdminTechSkillCategory,
  TechSkillCategoryWrite,
  TechSkillWrite,
} from './techSkillsApi';
import { splitIds } from './structureUi';

/** One editable row of a list-shaped skill field, keyed by column. */
export type Row = Record<string, string>;

export const emptySkillDraft = {
  id: '',
  name: '',
  lexiconName: '',
  kind: 'skill',
  summary: '',
  description: '',
  docsUrl: '',
  icon: '',
  sortOrder: '',
  categoryIds: '',
  aliases: '',
  whenToUse: '',
  whenNot: '',
  usageExamples: [] as Row[],
  reviewPoints: [] as Row[],
  pitfalls: [] as Row[],
  interviewAngles: [] as Row[],
  cheatSheet: [] as Row[],
  related: [] as Row[],
  interviewQuestionsJson: '',
  resumeSignalsJson: '',
  scaleProfileJson: '',
  incidentPlaybooksJson: '',
  courseLinksJson: '',
  productionChecklistJson: '',
  metadata: '',
};

export type SkillDraft = typeof emptySkillDraft;

export const emptyCategoryDraft = {
  id: '',
  title: '',
  summary: '',
  icon: 'FolderTree',
  sortOrder: '',
};

export type CategoryDraft = typeof emptyCategoryDraft;

/** The row-list fields of a skill, with the columns each one edits. */
const SKILL_ROW_FIELDS = {
  usageExamples: ['title', 'lang', 'code', 'note'],
  reviewPoints: ['point', 'detail'],
  pitfalls: ['title', 'detail'],
  interviewAngles: ['prompt', 'notes'],
  cheatSheet: ['term', 'meaning'],
  related: ['toId', 'kind'],
} as const;

type RowFieldKey = keyof typeof SKILL_ROW_FIELDS;

function splitLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Blank or unparseable falls back to the order the entry already has, because
 * the write path has no coalesce for this column: the update runs a bare
 * `sort_order = $18`, the upsert takes `excluded.sort_order`, and a payload with
 * `sortOrder: null` prepares as the int zero. Sending null would therefore
 * silently move the entry to the front of its group.
 */
function sortOrderOr(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  const value = Number(trimmed);
  return trimmed && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

function toRows(entries: readonly object[] | undefined, keys: readonly string[]): Row[] {
  return (entries ?? []).map((entry) => {
    const row: Row = {};
    for (const key of keys) {
      row[key] = String((entry as Record<string, unknown>)[key] ?? '');
    }
    return row;
  });
}

/** Drops rows the operator added but never filled in, so Save does not 400. */
function filledRows(rows: Row[]): Row[] {
  return rows.filter((row) => Object.values(row).some((value) => value.trim()));
}

function cell(row: Row, key: string): string {
  return row[key] ?? '';
}

/** Filled rows of one list field, projected onto exactly its columns. */
function rowsOut<K extends RowFieldKey>(
  draft: SkillDraft,
  key: K,
): Record<(typeof SKILL_ROW_FIELDS)[K][number], string>[] {
  return filledRows(draft[key]).map(
    (row) =>
      Object.fromEntries(
        SKILL_ROW_FIELDS[key].map((column) => [column, cell(row, column)]),
      ) as Record<(typeof SKILL_ROW_FIELDS)[K][number], string>,
  );
}

export function skillToDraft(skill: AdminTechSkill): SkillDraft {
  return {
    id: skill.id,
    name: skill.name,
    lexiconName: skill.lexiconName ?? '',
    kind: skill.kind || 'skill',
    summary: skill.summary,
    description: skill.description ?? '',
    docsUrl: skill.docsUrl ?? '',
    icon: skill.icon ?? '',
    sortOrder: String(skill.sortOrder ?? 0),
    categoryIds: (skill.categoryIds ?? []).join(', '),
    aliases: (skill.aliases ?? []).join(', '),
    whenToUse: (skill.whenToUse ?? []).join('\n'),
    whenNot: (skill.whenNot ?? []).join('\n'),
    usageExamples: toRows(skill.usageExamples, SKILL_ROW_FIELDS.usageExamples),
    reviewPoints: toRows(skill.reviewPoints, SKILL_ROW_FIELDS.reviewPoints),
    pitfalls: toRows(skill.pitfalls, SKILL_ROW_FIELDS.pitfalls),
    interviewAngles: toRows(skill.interviewAngles, SKILL_ROW_FIELDS.interviewAngles),
    cheatSheet: toRows(skill.cheatSheet, SKILL_ROW_FIELDS.cheatSheet),
    related: toRows(skill.related, SKILL_ROW_FIELDS.related),
    interviewQuestionsJson:
      skill.interviewQuestions !== undefined
        ? JSON.stringify(skill.interviewQuestions, null, 2)
        : '',
    resumeSignalsJson:
      skill.resumeSignals !== undefined ? JSON.stringify(skill.resumeSignals, null, 2) : '',
    scaleProfileJson:
      skill.scaleProfile !== undefined ? JSON.stringify(skill.scaleProfile, null, 2) : '',
    incidentPlaybooksJson:
      skill.incidentPlaybooks !== undefined ? JSON.stringify(skill.incidentPlaybooks, null, 2) : '',
    courseLinksJson:
      skill.courseLinks !== undefined ? JSON.stringify(skill.courseLinks, null, 2) : '',
    productionChecklistJson:
      skill.productionChecklist !== undefined
        ? JSON.stringify(skill.productionChecklist, null, 2)
        : '',
    // Round-tripped rather than dropped: the column is opaque to this panel, and
    // an edit that omitted it would leave the operator no way to see or fix it.
    metadata: skill.metadata === undefined ? '' : JSON.stringify(skill.metadata, null, 2),
  };
}

export function categoryToDraft(category: AdminTechSkillCategory): CategoryDraft {
  return {
    id: category.id,
    title: category.title,
    summary: category.summary ?? '',
    icon: category.icon ?? '',
    sortOrder: String(category.sortOrder ?? 0),
  };
}

export function categoryDraftToWrite(
  draft: CategoryDraft,
  id: string,
  fallbackSortOrder: number,
): TechSkillCategoryWrite {
  return {
    id,
    title: draft.title.trim(),
    summary: draft.summary,
    icon: draft.icon,
    sortOrder: sortOrderOr(draft.sortOrder, fallbackSortOrder),
  };
}

/**
 * Every skill write is a full replacement, so the body carries the whole entry —
 * including the arrays the form shows as rows. Sending a subset blanks the rest.
 */
export function draftToWrite(
  draft: SkillDraft,
  id: string,
  fallbackSortOrder: number,
): TechSkillWrite {
  const write: TechSkillWrite = {
    id,
    name: draft.name.trim(),
    lexiconName: draft.lexiconName.trim(),
    kind: draft.kind.trim() || 'skill',
    categoryIds: splitIds(draft.categoryIds),
    aliases: splitIds(draft.aliases),
    summary: draft.summary.trim(),
    description: draft.description,
    whenToUse: splitLines(draft.whenToUse),
    whenNot: splitLines(draft.whenNot),
    pitfalls: rowsOut(draft, 'pitfalls'),
    interviewAngles: rowsOut(draft, 'interviewAngles'),
    cheatSheet: rowsOut(draft, 'cheatSheet'),
    docsUrl: draft.docsUrl.trim(),
    usageExamples: rowsOut(draft, 'usageExamples'),
    reviewPoints: rowsOut(draft, 'reviewPoints'),
    related: rowsOut(draft, 'related').map((row) => ({
      toId: row.toId,
      kind: row.kind || 'related',
    })),
    icon: draft.icon.trim(),
    sortOrder: sortOrderOr(draft.sortOrder, fallbackSortOrder),
    // An emptied box is sent as {}: an omitted key leaves the stored metadata as it was.
    metadata: draft.metadata.trim() ? (JSON.parse(draft.metadata) as unknown) : {},
  };
  if (draft.interviewQuestionsJson.trim()) {
    write.interviewQuestions = JSON.parse(draft.interviewQuestionsJson) as unknown[];
  }
  if (draft.resumeSignalsJson.trim()) {
    write.resumeSignals = JSON.parse(draft.resumeSignalsJson) as Record<string, unknown>;
  }
  if (draft.scaleProfileJson.trim()) {
    write.scaleProfile = JSON.parse(draft.scaleProfileJson) as Record<string, unknown>;
  }
  if (draft.incidentPlaybooksJson.trim()) {
    write.incidentPlaybooks = JSON.parse(draft.incidentPlaybooksJson) as unknown[];
  }
  if (draft.courseLinksJson.trim()) {
    write.courseLinks = JSON.parse(draft.courseLinksJson) as unknown[];
  }
  if (draft.productionChecklistJson.trim()) {
    write.productionChecklist = JSON.parse(draft.productionChecklistJson) as string[];
  }
  return write;
}

/**
 * `validateSkill` on the server answers a bad relation with a bare 400 and no
 * field, so the same three rules run here where the offending row is on screen.
 */
export function relationError(draft: SkillDraft, id: string): string | null {
  const seen = new Set<string>();
  for (const row of filledRows(draft.related)) {
    const toId = cell(row, 'toId').trim();
    if (!toId) return 'Every related entry needs a skill id.';
    if (toId === id) return 'A skill cannot relate to itself.';
    const key = `${toId} ${cell(row, 'kind').trim() || 'related'}`;
    if (seen.has(key)) return `Duplicate relation: ${toId}.`;
    seen.add(key);
  }
  return null;
}

export function metadataError(draft: SkillDraft): string | null {
  if (!draft.metadata.trim()) return null;
  try {
    JSON.parse(draft.metadata);
    return null;
  } catch {
    return 'Metadata must be valid JSON.';
  }
}

const EXTENDED_JSON_FIELDS: ReadonlyArray<
  readonly [
    key: keyof Pick<
      SkillDraft,
      | 'interviewQuestionsJson'
      | 'resumeSignalsJson'
      | 'scaleProfileJson'
      | 'incidentPlaybooksJson'
      | 'courseLinksJson'
      | 'productionChecklistJson'
    >,
    label: string,
    shape: 'array' | 'object',
  ]
> = [
  ['interviewQuestionsJson', 'Interview questions', 'array'],
  ['resumeSignalsJson', 'Resume signals', 'object'],
  ['scaleProfileJson', 'Scale profile', 'object'],
  ['incidentPlaybooksJson', 'Incident playbooks', 'array'],
  ['courseLinksJson', 'Course links', 'array'],
  ['productionChecklistJson', 'Production checklist', 'array'],
];

export function extendedFieldsError(draft: SkillDraft): string | null {
  for (const [key, label, shape] of EXTENDED_JSON_FIELDS) {
    const raw = draft[key].trim();
    if (!raw) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return `${label} must be valid JSON.`;
    }
    if (shape === 'array' && !Array.isArray(parsed)) {
      return `${label} must be a JSON array.`;
    }
    if (shape === 'object' && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) {
      return `${label} must be a JSON object.`;
    }
  }
  return null;
}
