import { describe, expect, it } from 'vitest';
import {
  renderTemplatePayload,
  resolveTemplateValues,
  templateProblems,
  templateVariables,
} from '@linearbits/shared/templates';
import { COACH_PROMPT_CATEGORIES, COACH_PROMPTS } from './coachPrompts';

const NOW = new Date(2026, 11, 26, 9);

/** A blank can be plural: "bloom filters works" reads wrong, and so does "what does {{topic}} do". */
const VERB_AFTER_BLANK =
  /\}\}(<\/[a-z]+>)? (is|was|has|does|works|needs|keeps|takes|makes|gives|leaves|stops|behaves|exists|comes|costs|asks|charges|gets|shows|solves|pays)\b|\b(does|was) \{\{/;

function fill(id: string, answers: Readonly<Record<string, string>>) {
  const prompt = COACH_PROMPTS.find((item) => item.id === id)!;
  const variables = templateVariables(prompt);
  const resolved = resolveTemplateValues({ variables, typed: answers, now: NOW });
  const values = Object.fromEntries(
    Object.entries(resolved).map(([key, item]) => [key, item.value]),
  );
  return renderTemplatePayload(prompt.payload, values, { variables }).prompt ?? '';
}

describe('coach prompts', () => {
  it('has unique ids and every group is used', () => {
    expect(new Set(COACH_PROMPTS.map((prompt) => prompt.id)).size).toBe(COACH_PROMPTS.length);
    expect(new Set(COACH_PROMPTS.map((prompt) => prompt.category))).toEqual(
      new Set(COACH_PROMPT_CATEGORIES.map((category) => category.id)),
    );
  });

  it.each(COACH_PROMPTS.map((prompt) => [prompt.id, prompt] as const))(
    '%s describes every gap and fits in one message',
    (_id, prompt) => {
      expect(templateProblems(prompt.payload)).toEqual([]);
      expect(prompt.payload.prompt).not.toMatch(VERB_AFTER_BLANK);
      const variables = templateVariables(prompt);
      expect(variables.map((item) => item.key).sort()).toEqual(
        (prompt.variables ?? []).map((item) => item.key).sort(),
      );
      for (const item of variables) {
        const example = item.placeholder ?? item.defaultValue ?? '';
        expect(example, `${prompt.id}: ${item.key} needs an example`).not.toBe('');
        expect(example.toLowerCase()).not.toBe(item.label.toLowerCase());
        if (item.type === 'choice') {
          expect(item.options?.map((option) => option.value)).toContain(item.defaultValue);
        }
      }
      const answers = Object.fromEntries(
        variables.flatMap((item) => (item.defaultValue ? [] : [[item.key, `my ${item.key}`]])),
      );
      const full = fill(prompt.id, answers);
      expect(full).not.toMatch(/\[\[|\{\{|\n{3,}| {2,}| \./);
      expect(full.length).toBeLessThan(2000);
      const short = fill(
        prompt.id,
        Object.fromEntries(
          variables.flatMap((item) =>
            item.defaultValue || item.optional ? [] : [[item.key, `my ${item.key}`]],
          ),
        ),
      );
      expect(short).not.toMatch(/\[\[|\{\{|\n{3,}| {2,}| \./);
    },
  );

  it('changes the wording with the level and the tone', () => {
    expect(fill('explain-simply', { topic: 'heaps', level: 'none' })).toMatch(/new to this/);
    expect(fill('explain-simply', { topic: 'heaps', level: 'most' })).toMatch(/Skip the basics/);
    const answers = { message: 'Where is it?', outcome: 'send it today' };
    expect(fill('customer-reply', { ...answers, tone: 'formal' })).toMatch(/formal tone/);
    expect(fill('customer-reply', { ...answers, tone: 'direct' })).toMatch(/short and direct/);
  });

  it('starts a week plan on the coming Monday', () => {
    expect(fill('plan-week', { goal: 'pass a coding interview' })).toMatch(
      /28 December 2026|December 28, 2026/,
    );
  });
});
