import { pullProblemDoodlesResult } from '@/platform/api/contentApi';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import { SCRIBBLE_SPEC_IDS } from '@/content/_generated/scribbleSpecIds';
import type {
  CodeNote,
  CodeRole,
  ScribbleSpec,
  SpecTone,
} from '../../notebook/scribble/spec/scribbleSpec';

/*
 * Line notes from a problem's doodle explainer. Its last step annotates the Go
 * reference solution line by line (`note`, a `role` glyph and a `why`), and
 * Type-along shows those notes over the same lines. The spec comes from the
 * doodles endpoint, which withholds it until the viewer may see the solution;
 * a locked or failed load just yields no notes.
 */

export interface DoodleLineNote {
  cue: 'doodle';
  title: string;
  detail: string;
  role: CodeRole;
  tone: SpecTone;
}

const IDS: ReadonlySet<string> = new Set(SCRIBBLE_SPEC_IDS);

/** A role for a line nobody annotated, read off its shape. */
export function inferCodeRole(line: string): CodeRole {
  const text = line.trim();
  if (/^(return|yield)\b/.test(text)) return 'result';
  if (/^(for|while|do)\b/.test(text) || /\.forEach\(/.test(text)) return 'loop';
  if (/^(if|} else if|elif|else if)\b/.test(text)) {
    return /\b(return|break|continue)\b/.test(text) ||
      /(== nil|== null|len\(\w+\) == 0|\.length === 0)/.test(text)
      ? 'guard'
      : 'branch';
  }
  if (/^(switch|case|match)\b/.test(text)) return 'branch';
  if (/\bsort\.|\.sort\(|sorted\(|Arrays\.sort|Collections\.sort/.test(text)) return 'sort';
  if (/\b(heap\.Pop|\.pop\(|\.poll\(|\.shift\(|\.removeFirst\(|\.removeLast\()/.test(text))
    return 'pop';
  if (/\b(append\(|heap\.Push|\.push\(|\.add\(|\.offer\(|\.append\(|\.addLast\()/.test(text))
    return 'push';
  if (/^\w+(, \w+)* = \w+(\.\w+)?, \w+/.test(text) || /\.(next|left|right|prev)\s*=/.test(text))
    return 'move';
  if (/\w+\[[^\]]+\]\s*=[^=]/.test(text) || /\.(put|set)\(/.test(text)) return 'store';
  if (/(\+\+|--|\+=|-=|\*=|max\(|min\(|Math\.(max|min))/.test(text)) return 'update';
  if (/:=|\b(var|let|const|new)\b|make\(/.test(text)) return 'setup';
  if (/\w+\[[^\]]+\]/.test(text) || /\.(get|has|contains)\(/.test(text)) return 'lookup';
  return 'update';
}

const tabs = (text: string) => text.replaceAll('\t', '  ');

/**
 * The code notes of `spec` laid on `source`, keyed by 0-based line. A note
 * lands on the first free line containing its `match`, as the doodle code
 * scene does. A source in another language matches few notes, so a source
 * that misses most of them gets none rather than stray hits.
 */
export function doodleLineNotes(
  spec: ScribbleSpec,
  source: string,
): ReadonlyMap<number, DoodleLineNote> {
  const scene = spec.steps.find((step) => step.scene.kind === 'code')?.scene;
  const notes: readonly CodeNote[] = scene?.kind === 'code' ? scene.notes : [];
  const lines = source.split('\n').map(tabs);
  const out = new Map<number, DoodleLineNote>();
  for (const note of notes) {
    const match = tabs(note.match);
    const index = lines.findIndex((line, i) => !out.has(i) && line.includes(match));
    if (index < 0) continue;
    out.set(index, {
      cue: 'doodle',
      title: note.note,
      detail: note.why ?? '',
      role: note.role ?? inferCodeRole(lines[index]!),
      tone: note.tone,
    });
  }
  return notes.length && out.size >= notes.length * 0.6 ? out : new Map();
}

const specs = new Map<string, Promise<ScribbleSpec | null>>();
registerContentAudienceCacheClearer(() => specs.clear());

/** The problem's reference doodle spec, or null when it has none or it is locked. */
export function loadDoodleSpec(itemId: string): Promise<ScribbleSpec | null> {
  if (!IDS.has(itemId)) return Promise.resolve(null);
  let spec = specs.get(itemId);
  if (!spec) {
    spec = pullProblemDoodlesResult(itemId).then(
      (result) => {
        const data = result.ok ? (result.data as ScribbleSpec | null) : null;
        if (!data || data.itemId !== itemId || !Array.isArray(data.steps)) {
          specs.delete(itemId);
          return null;
        }
        return data;
      },
      () => {
        specs.delete(itemId);
        return null;
      },
    );
    specs.set(itemId, spec);
  }
  return spec;
}

export function hasDoodleSpec(itemId: string): boolean {
  return IDS.has(itemId);
}
