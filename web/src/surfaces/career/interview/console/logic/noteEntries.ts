export type NoteTag = 'note' | 'strength' | 'concern' | 'flag';

export interface NoteEntry {
  id: string;
  at: number; // seconds since recording start
  questionId?: string | undefined;
  tag: NoteTag;
  text: string;
}

export const NOTE_TAGS: { value: NoteTag; label: string }[] = [
  { value: 'note', label: 'Note' },
  { value: 'strength', label: 'Strength' },
  { value: 'concern', label: 'Concern' },
  { value: 'flag', label: 'Flag' },
];

const BLOCK_RE = /<!--interview-entries\s*([\s\S]*?)-->/;
const RICH_BLOCK_RE = /<!--interview-blocks\s*([\s\S]*?)-->/;
const VALID_TAGS: readonly NoteTag[] = ['note', 'strength', 'concern', 'flag'];

function isNoteEntry(value: unknown): value is NoteEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string') return false;
  if (typeof v.at !== 'number' || !Number.isFinite(v.at)) return false;
  if (typeof v.text !== 'string') return false;
  if (typeof v.tag !== 'string' || !VALID_TAGS.includes(v.tag as NoteTag)) return false;
  if (v.questionId !== undefined && typeof v.questionId !== 'string') return false;
  return true;
}

export function serializeNotes(
  entries: NoteEntry[],
  freeText = '',
  blocksJson: string | null = null,
): string {
  const base = freeText.trim();
  const blocks = blocksJson
    ? `<!--interview-blocks\n${blocksJson.replace(/>/g, '\\u003e')}\n-->`
    : '';
  if (entries.length === 0) return [base, blocks].filter(Boolean).join('\n\n');
  // The block ends at the first "-->", so a note like "BFS --> DFS" cut the JSON
  // short and every entry was dropped. \u003e reads back as ">" in JSON.parse.
  const json = JSON.stringify(entries).replace(/>/g, '\\u003e');
  const block = `<!--interview-entries\n${json}\n-->`;
  return [base, block, blocks].filter(Boolean).join('\n\n');
}

export function parseNotes(notes: string): {
  entries: NoteEntry[];
  freeText: string;
  blocksJson: string | null;
} {
  const match = notes.match(BLOCK_RE);
  const richMatch = notes.match(RICH_BLOCK_RE);
  const freeText = notes.replace(BLOCK_RE, '').replace(RICH_BLOCK_RE, '').trim();
  let blocksJson: string | null = null;
  if (richMatch) {
    try {
      const raw = (richMatch[1] ?? '').trim();
      if (Array.isArray(JSON.parse(raw))) blocksJson = raw;
    } catch {
      blocksJson = null;
    }
  }
  if (!match) return { entries: [], freeText, blocksJson };

  try {
    const parsed: unknown = JSON.parse((match[1] ?? '').trim());
    if (!Array.isArray(parsed) || !parsed.every(isNoteEntry)) {
      return { entries: [], freeText, blocksJson };
    }
    return { entries: parsed as NoteEntry[], freeText, blocksJson };
  } catch {
    return { entries: [], freeText, blocksJson };
  }
}

export function addNoteEntry(
  entries: NoteEntry[],
  entry: Omit<NoteEntry, 'id'>,
  id: string,
): NoteEntry[] {
  return [...entries, { ...entry, id }];
}

/** Minimal question shape needed to thread notes — id + display text. */
export interface QuestionRef {
  id: string;
  text: string;
}

/** Notes indexed by the question they are linked to (unlinked entries are omitted). */
export function notesByQuestionId(entries: NoteEntry[]): Map<string, NoteEntry[]> {
  const byId = new Map<string, NoteEntry[]>();
  for (const entry of entries) {
    if (!entry.questionId) continue;
    const list = byId.get(entry.questionId);
    if (list) list.push(entry);
    else byId.set(entry.questionId, [entry]);
  }
  return byId;
}

/** A question and the notes threaded under it. `questionId: null` is the unlinked bucket. */
export interface NoteThread {
  questionId: string | null;
  /** Question text, or null for the unlinked bucket. */
  question: string | null;
  entries: NoteEntry[];
}

/**
 * Group notes under the question they answer, in question order, followed by an
 * unlinked bucket for notes with no (or a stale) questionId. Empty threads drop out.
 */
export function groupNotesByQuestion(entries: NoteEntry[], questions: QuestionRef[]): NoteThread[] {
  const byId = notesByQuestionId(entries);
  const linked = new Set(questions.map((q) => q.id));
  const threads: NoteThread[] = [];
  for (const q of questions) {
    const list = byId.get(q.id);
    if (list && list.length > 0) {
      threads.push({ questionId: q.id, question: q.text, entries: list });
    }
  }
  const unlinked = entries.filter((e) => !e.questionId || !linked.has(e.questionId));
  if (unlinked.length > 0) {
    threads.push({ questionId: null, question: null, entries: unlinked });
  }
  return threads;
}
