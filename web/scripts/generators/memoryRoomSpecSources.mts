/**
 * The Memory Room specs in `linear-memory-language-oss/docs/memory-room-specs`,
 * read once for the v3.1 linter and the depth-room spec index. A spec is
 * identified by its YAML `room.grammar` and `room.publication_state`, never by
 * its filename.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

/** Grammars the v3 Human Inference linter checks; older specs are archived references. */
export const HUMAN_INFERENCE_GRAMMARS: ReadonlySet<string> = new Set(['v3.0', 'v3.1']);

export type MemoryRoomSpecFile = Readonly<{
  /** Absolute path of the markdown file. */
  file: string;
  /** Filename without `.md`. */
  stem: string;
  /** The parsed `room:` mapping, or null when the YAML block is missing or malformed. */
  room: Readonly<Record<string, unknown>> | null;
  error?: string;
}>;

export function extractYamlBlock(markdown: string): unknown {
  const match = markdown.match(/```yaml\s*\n([\s\S]*?)\n```/);
  if (!match || !match[1]) {
    throw new Error('No ```yaml code block found in markdown.');
  }
  return YAML.parse(match[1]);
}

export function readMemoryRoomSpecFile(file: string): MemoryRoomSpecFile {
  const stem = file.replace(/^.*[\\/]/, '').replace(/\.md$/, '');
  try {
    const parsed = extractYamlBlock(readFileSync(file, 'utf8')) as { room?: unknown } | null;
    const room = parsed?.room;
    if (!room || typeof room !== 'object' || Array.isArray(room)) {
      return { file, stem, room: null, error: 'Spec does not contain root `room:` property.' };
    }
    return { file, stem, room: room as Record<string, unknown> };
  } catch (error) {
    return { file, stem, room: null, error: (error as Error).message };
  }
}

/** Every top-level `.md` spec in the directory, sorted by filename. */
export function readMemoryRoomSpecDir(dir: string): readonly MemoryRoomSpecFile[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => readMemoryRoomSpecFile(join(dir, name)));
}

export function specGrammar(spec: MemoryRoomSpecFile): string {
  return typeof spec.room?.grammar === 'string' ? spec.room.grammar : '';
}
