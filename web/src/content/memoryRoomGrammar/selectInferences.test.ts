import { describe, expect, it } from 'vitest';
import { parseGrammarMarkdown } from './parseGrammarMarkdown';
import { selectInferences } from './selectInferences';

const RULE = `#### A wait that lasts

| Field | Value |
| --- | --- |
| id | aged-wait |
| name | A wait that lasts |
| meaning | A long elapsed wait |
| observation | The same sitter has aged beside a portrait taken when the wait began. |
| inference | The sitter stayed through a comically long wait. |
| hops | 2 |
| code | Measure elapsed time for this execution. |
| when | Show a long wait during one execution. |
| guard | Keep the same pose and an earlier portrait; age alone says nothing about runtime. |
| budget | One portrait and one existing character. |
| prompt | Keep the face recognisable across the two ages. |
| question | What does the earlier portrait tell you about the wait? |
| hint | Compare the same sitter in the portrait and on the chair. |
| nearMiss | A worst-case growth rate |
| nearMissRequires | The canonical complexity climb. |`;

function grammar(rules = RULE) {
  return parseGrammarMarkdown(
    `# The Memory Room Grammar — v2.3\n\n### 3.7 Inference cues\n\n${rules}`,
  );
}

describe('selectInferences', () => {
  it('reads complete rule fields and preserves long guards verbatim', () => {
    const guard = `${'The before-and-after state must be visible. '.repeat(12)}Final guard.`;
    const source = RULE.replace('age alone says nothing about runtime.', guard);
    const [rule] = selectInferences(grammar(source));
    expect(rule?.id).toBe('aged-wait');
    expect(rule?.hops).toBe(2);
    expect(rule?.guard).toContain(guard);
    expect(rule?.nearMissRequires).toBe('The canonical complexity climb.');
  });

  it.each<[string, string, RegExp]>([
    [
      'missing field',
      RULE.replace(
        '| guard | Keep the same pose and an earlier portrait; age alone says nothing about runtime. |\n',
        '',
      ),
      /missing field guard/,
    ],
    ['empty field', RULE.replace('| hops | 2 |', '| hops | |'), /empty field hops/],
    ['unknown field', RULE.replace('| hops | 2 |', '| hop | 2 |'), /unknown field hop/],
    ['duplicate field', `${RULE}\n| hops | 1 |`, /duplicate field hops/],
    ['unsafe id', RULE.replace('| id | aged-wait |', '| id | ../aged-wait |'), /unsafe id/],
    ['invalid hops', RULE.replace('| hops | 2 |', '| hops | 3 |'), /hops must be 1 or 2/],
    ['missing header', RULE.replace('| Field | Value |', '| Name | Details |'), /Field \| Value/],
    ['malformed row', RULE.replace('| hops | 2 |', '| hops | 2 | extra |'), /exactly two cells/],
    ['unheaded table', RULE.replace('#### A wait that lasts\n\n', ''), /own level-four heading/],
    [
      'separated table',
      RULE.replace('#### A wait that lasts', '#### A wait that lasts\n\nA detached paragraph.'),
      /immediately after/,
    ],
  ])('fails closed for a %s', (_label, source, message) => {
    expect(() => selectInferences(grammar(source))).toThrow(message);
  });

  it('rejects duplicate ids even when rule titles differ', () => {
    const duplicate = RULE.replace('#### A wait that lasts', '#### Another wait');
    expect(() => selectInferences(grammar(`${RULE}\n\n${duplicate}`))).toThrow(
      /Duplicate.*aged-wait/,
    );
  });

  it('requires one populated canonical section', () => {
    expect(() => selectInferences(grammar(''))).toThrow(/must contain rules/);
    const missing = grammar();
    missing.sections = [];
    expect(() => selectInferences(missing)).toThrow(/exactly one section 3.7/);
    const duplicate = grammar();
    duplicate.sections.push(duplicate.sections[0]!);
    expect(() => selectInferences(duplicate)).toThrow(/exactly one section 3.7/);
  });
});
