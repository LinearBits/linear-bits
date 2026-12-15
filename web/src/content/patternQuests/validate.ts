import type { PatternQuestDef } from './types';

function isComboChoice(label: string, icon: string): boolean {
  return icon === 'combo' || label.includes(' + ');
}

/** Returns validation errors; empty array means the quest is valid. */
export function validatePatternQuest(quest: PatternQuestDef): string[] {
  const errors: string[] = [];
  const qs = quest.questions ?? [];

  if (qs.length < 2 || qs.length > 50) {
    errors.push(`expected 2–50 questions, got ${qs.length}`);
  }

  let comboChoices = 0;

  for (const question of qs) {
    const correct = question.choices.filter((c) => c.correct);
    if (correct.length !== 1) {
      errors.push(`${question.id}: expected exactly 1 correct choice, got ${correct.length}`);
    }
    if (!question.highlights?.length) {
      errors.push(`${question.id}: highlights must be non-empty`);
    }
    for (const choice of question.choices) {
      if (isComboChoice(choice.label, choice.icon)) comboChoices += 1;
    }
  }

  if (comboChoices < 1) {
    errors.push(
      'bank must include at least one combo-style choice (icon combo or label containing " + ")',
    );
  }

  return errors;
}
