import { describe, expect, it } from 'vitest';
import { allPatternQuests } from '@/content/patternQuests';
import { patternChoiceSnippet } from './patternChoiceCode';
import { patternChoiceRationale } from './patternChoiceReview';

const PLACEHOLDER_LABEL =
  /Pattern scan \+ match|Unstructured multi-pass scan|Stack \+ heap merge|BFS \+ swap chain|Union-Find \+ swap|DFS \+ write back|Window \+ hash dedupe/;

describe('Pattern Quest choice code', () => {
  it('covers every question and answer with a contextual snippet', () => {
    const problems: string[] = [];
    let questionCount = 0;
    let choiceCount = 0;

    for (const quest of allPatternQuests()) {
      for (const question of quest.questions) {
        questionCount += 1;
        if (/\(form \d+\)|\(variant \d+\)/i.test(`${question.prompt} ${question.explain}`)) {
          problems.push(`${question.id}: visible form marker`);
        }
        for (const highlight of question.highlights) {
          if (!question.prompt.toLowerCase().includes(highlight.toLowerCase())) {
            problems.push(`${question.id}: highlight not found: ${highlight}`);
          }
        }
        const correctLabel = question.choices.find((choice) => choice.correct)?.label ?? '';
        for (const choice of question.choices) {
          choiceCount += 1;
          if (PLACEHOLDER_LABEL.test(choice.label)) {
            problems.push(`${question.id}: placeholder choice: ${choice.label}`);
          }
          const snippet = patternChoiceSnippet(quest.topicId, question, choice);
          if (!snippet.code.includes(choice.label)) {
            problems.push(`${question.id}: code omits choice label: ${choice.label}`);
          }
          if (!snippet.code.includes(question.prompt)) {
            problems.push(`${question.id}: code omits question cue: ${choice.label}`);
          }
          if (snippet.code.split('\n').length < 4) {
            problems.push(`${question.id}: code is too short: ${choice.label}`);
          }
          const expectedLanguage = quest.topicId === 'database' ? 'sql' : 'python';
          if (snippet.language !== expectedLanguage) {
            problems.push(`${question.id}: expected ${expectedLanguage}: ${choice.label}`);
          }
          if (!choice.correct) {
            const rationale = patternChoiceRationale(question, choice);
            if (!rationale.includes(correctLabel)) {
              problems.push(`${question.id}: rationale omits correct approach: ${choice.label}`);
            }
            if (rationale.includes('does not preserve the decisive constraint')) {
              problems.push(`${question.id}: generic rationale: ${choice.label}`);
            }
          }
        }
      }
    }

    expect(questionCount).toBe(1_008);
    expect(choiceCount).toBe(4_032);
    expect(problems).toEqual([]);
  });

  it('uses specific implementations for distinctive approaches', () => {
    const arrays = allPatternQuests().find((quest) => quest.topicId === 'arrays')!;
    const pairSum = arrays.questions.find((question) => question.id === 'arrays-pq-02')!;
    const rotate = arrays.questions.find((question) => question.id === 'arrays-pq-03')!;
    const maxProduct = arrays.questions.find((question) => question.id === 'arrays-pq-05')!;
    const majority = arrays.questions.find((question) => question.id === 'arrays-pq-08')!;
    const database = allPatternQuests().find((quest) => quest.topicId === 'database')!;
    const missingOrders = database.questions[0]!;

    const sortThenScan = patternChoiceSnippet(
      'arrays',
      pairSum,
      pairSum.choices.find((choice) => choice.label === 'Sort, then converge two pointers')!,
    ).code;
    expect(sortThenScan).toContain('def sort_then_scan');
    expect(sortThenScan).toContain('values = sorted(values)');
    expect(sortThenScan).not.toContain('def scan_from_both_ends');
    expect(
      patternChoiceSnippet(
        'arrays',
        rotate,
        rotate.choices.find(
          (choice) => choice.label === 'Reverse all, then the first k and the last n-k',
        )!,
      ).code,
    ).toContain('def rotate_right');
    // The reversed order rotates left; it must not borrow the right rotation.
    expect(
      patternChoiceSnippet(
        'arrays',
        rotate,
        rotate.choices.find(
          (choice) => choice.label === 'Reverse the first k, then the rest, then the whole',
        )!,
      ).code,
    ).not.toContain('def rotate_right');
    expect(
      patternChoiceSnippet(
        'arrays',
        maxProduct,
        maxProduct.choices.find(
          (choice) => choice.label === 'DP tracking max and min product ending here',
        )!,
      ).code,
    ).toContain('def max_product');
    expect(
      patternChoiceSnippet(
        'arrays',
        majority,
        majority.choices.find((choice) => choice.correct)!,
      ).code,
    ).toContain('def majority');
    expect(
      patternChoiceSnippet(
        'database',
        missingOrders,
        missingOrders.choices.find((choice) => choice.correct)!,
      ),
    ).toMatchObject({ language: 'sql', languageLabel: 'SQL' });
  });
});
