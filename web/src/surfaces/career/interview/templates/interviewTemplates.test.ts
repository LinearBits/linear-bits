import { describe, expect, it } from 'vitest';
import {
  templateProblems,
  templateReferences,
  type TemplateDefinition,
} from '@linearbits/shared/templates';
import {
  AGENDA_TEMPLATES,
  OBJECTIVE_TEMPLATES,
  PREP_CATEGORIES,
  readAgendaItems,
} from '../console/panels/prep/prepTemplates';
import { RUBRIC_DEFINITIONS, readRubricCriteria } from '../console/logic/rubricLibrary';
import { RUBRIC_CATEGORIES } from '../console/logic/rubricTemplates';
import { PROFILE_DEFINITIONS } from '../console/consoleTemplates';
import {
  STUDY_PLAN_CATEGORIES,
  STUDY_PLAN_TEMPLATES,
  readPlanSteps,
} from '../study/studyPlanTemplates';
import { MAX_OPTION, MAX_OPTIONS } from '../toolkit/polls/pollsLogic';
import { POLL_CATEGORIES, POLL_TEMPLATES } from '../toolkit/polls/pollTemplates';
import { readRetroColumns } from '../toolkit/retro/retroLogic';
import { RETRO_CATEGORIES, RETRO_TEMPLATES } from '../toolkit/retro/retroTemplates';
import { readTimerStages } from '../toolkit/timer/timerLogic';
import { TIMER_CATEGORIES, TIMER_TEMPLATES } from '../toolkit/timer/timerTemplates';

const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

describe('built-in interview templates', () => {
  const lists: [
    string,
    readonly { id: string; category?: string | undefined }[],
    readonly { id: string }[],
  ][] = [
    ['scorecards', RUBRIC_DEFINITIONS, RUBRIC_CATEGORIES],
    ['schedules', TIMER_TEMPLATES, TIMER_CATEGORIES],
    ['retros', RETRO_TEMPLATES, RETRO_CATEGORIES],
    ['polls', POLL_TEMPLATES, POLL_CATEGORIES],
    ['objectives', OBJECTIVE_TEMPLATES, PREP_CATEGORIES],
    ['agendas', AGENDA_TEMPLATES, PREP_CATEGORIES],
    ['study plans', STUDY_PLAN_TEMPLATES, STUDY_PLAN_CATEGORIES],
  ];

  it.each(lists)('%s have their own ids and a group the gallery shows', (_name, items, groups) => {
    expect(new Set(ids(items)).size).toBe(items.length);
    for (const item of items) expect(ids(groups)).toContain(item.category);
  });

  it('describes every variable it uses, and uses every one it describes', () => {
    const written: readonly TemplateDefinition[] = [
      ...OBJECTIVE_TEMPLATES,
      ...AGENDA_TEMPLATES,
      ...STUDY_PLAN_TEMPLATES,
      ...RUBRIC_DEFINITIONS,
      ...PROFILE_DEFINITIONS,
    ];
    for (const template of written) {
      expect(templateProblems(template.payload), template.id).toEqual([]);
      const used = templateReferences(template.payload).map((item) => item.key);
      const described = (template.variables ?? []).map((item) => item.key);
      expect([...new Set(used)].sort(), template.id).toEqual([...described].sort());
    }
  });

  it('fits its own limits, so nothing written here is cut when it is used', () => {
    for (const { id, payload } of RUBRIC_DEFINITIONS) {
      expect(readRubricCriteria(payload), id).toEqual(payload.criteria);
    }
    for (const { id, stages } of TIMER_TEMPLATES)
      expect(readTimerStages(stages), id).toEqual(stages);
    for (const { id, columns } of RETRO_TEMPLATES) {
      expect(readRetroColumns(columns), id).toEqual(
        columns.map(({ title, hint }) => ({ title, hint })),
      );
    }
    for (const { id, payload } of AGENDA_TEMPLATES) {
      expect(readAgendaItems(payload), id).toEqual(payload.items);
    }
    for (const { id, question, options } of POLL_TEMPLATES) {
      expect(question.length, id).toBeLessThanOrEqual(180);
      expect(options.length, id).toBeLessThanOrEqual(MAX_OPTIONS);
      for (const option of options) expect(option.length, option).toBeLessThanOrEqual(MAX_OPTION);
    }
    for (const { id, payload } of STUDY_PLAN_TEMPLATES) {
      expect(readPlanSteps(payload['steps']).length, id).toBeGreaterThanOrEqual(4);
    }
  });

  it('names a schedule’s real length', () => {
    for (const { id, label, stages } of TIMER_TEMPLATES) {
      const total = stages.reduce((sum, stage) => sum + stage.minutes, 0);
      expect(label, id).toContain(`${total} min`);
    }
  });

  it('keeps the plain two-option poll first among custom ones, for boards that ask for that kind', () => {
    expect(POLL_TEMPLATES.find((item) => item.kind === 'custom')?.id).toBe('custom');
    expect(POLL_TEMPLATES.find((item) => item.kind === 'hire')?.id).toBe('hire');
  });

  it('keeps every poll about a candidate off a shared board', () => {
    const interview = POLL_TEMPLATES.filter((item) => item.category === 'interview');
    expect(interview.length).toBeGreaterThan(2);
    for (const { id, kind } of interview) expect(kind, id).toBe('hire');
  });
});
