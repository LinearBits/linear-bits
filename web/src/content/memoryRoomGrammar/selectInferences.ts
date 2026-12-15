import type { GrammarBlock, MemoryRoomGrammar, ShowcaseInference } from './types';

const FIELDS = [
  'id',
  'name',
  'meaning',
  'observation',
  'inference',
  'hops',
  'code',
  'when',
  'guard',
  'budget',
  'prompt',
  'question',
  'hint',
  'nearMiss',
  'nearMissRequires',
] as const satisfies readonly (keyof ShowcaseInference)[];

function parseInference(block: GrammarBlock | undefined, heading: string): ShowcaseInference {
  const fail = (reason: string): never => {
    throw new Error(`Memory inference ${heading}: ${reason}`);
  };
  if (
    block?.kind !== 'table' ||
    block.header.length !== 2 ||
    block.header[0] !== 'Field' ||
    block.header[1] !== 'Value'
  ) {
    return fail('expected a Field | Value table immediately after the heading');
  }
  const fields = new Map<string, string>();
  for (const row of block.rows) {
    if (row.length !== 2) return fail('every field row must contain exactly two cells');
    const key = row[0]!.trim();
    const value = row[1]!.trim();
    if (!FIELDS.some((field) => field === key)) return fail(`unknown field ${key}`);
    if (fields.has(key)) return fail(`duplicate field ${key}`);
    if (!value) return fail(`empty field ${key}`);
    fields.set(key, value);
  }
  for (const field of FIELDS) {
    if (!fields.has(field)) return fail(`missing field ${field}`);
  }
  const values = Object.fromEntries(fields) as Record<(typeof FIELDS)[number], string>;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.id)) return fail(`unsafe id ${values.id}`);
  if (values.hops !== '1' && values.hops !== '2') return fail('hops must be 1 or 2');
  return { ...values, hops: values.hops === '1' ? 1 : 2 };
}

export function selectInferences(grammar: MemoryRoomGrammar): ShowcaseInference[] {
  const sections = grammar.sections.filter((section) => section.number === '3.7');
  if (sections.length !== 1) throw new Error('Memory inferences require exactly one section 3.7');
  const blocks = sections[0]!.blocks;
  const result: ShowcaseInference[] = [];
  const ids = new Set<string>();
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]!;
    if (block.kind === 'heading' && block.level === 4) {
      const inference = parseInference(blocks[index + 1], block.text);
      if (ids.has(inference.id)) throw new Error(`Duplicate memory inference id ${inference.id}`);
      ids.add(inference.id);
      result.push(inference);
      index += 1;
    } else if (block.kind === 'table' || block.kind === 'heading') {
      throw new Error('Memory inference tables require their own level-four heading');
    }
  }
  if (result.length === 0) throw new Error('Memory inference section 3.7 must contain rules');
  return result;
}
