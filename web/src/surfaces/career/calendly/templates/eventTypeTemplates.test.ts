import { describe, expect, it } from 'vitest';
import {
  renderTemplatePayload,
  resolveTemplateValues,
  plainTemplateValues,
  templateProblems,
  templateVariables,
  variablePlaceholder,
} from '@linearbits/shared/templates';
import { INVITE_CATEGORIES, INVITE_FACTS, INVITE_TEMPLATES } from '../share/inviteTemplates';
import { BOOKING_RULES_PRESETS } from '../eventTypePresets';
import {
  EVENT_TYPE_CATEGORIES,
  EVENT_TYPE_TEMPLATES,
  eventTypeInputFrom,
} from './eventTypeTemplates';
import { minutesText, spanText } from './eventTypeText';

const LISTS = [
  ['event types', EVENT_TYPE_TEMPLATES, EVENT_TYPE_CATEGORIES],
  ['invites', INVITE_TEMPLATES, INVITE_CATEGORIES],
] as const;

describe.each(LISTS)('%s', (_name, templates, categories) => {
  it('has unique ids and names, a group that exists, and tags that parse', () => {
    expect(new Set(templates.map((item) => item.id)).size).toBe(templates.length);
    expect(new Set(templates.map((item) => item.title)).size).toBe(templates.length);
    const groups = new Set(categories.map((item) => item.id));
    for (const template of templates) {
      expect(groups.has(template.category ?? ''), template.id).toBe(true);
      expect(template.when, template.id).toBeTruthy();
      expect(templateProblems(template.payload), template.id).toEqual([]);
    }
    for (const group of groups) {
      expect(
        templates.some((item) => item.category === group),
        group,
      ).toBe(true);
    }
  });

  it('describes every variable it uses, and uses every one it describes', () => {
    const facts = new Set(INVITE_FACTS.map((item) => item.key));
    for (const template of templates) {
      const used = templateVariables(template).map((item) => item.key);
      const described = new Set((template.variables ?? []).map((item) => item.key));
      expect(
        used.filter((key) => !described.has(key) && !facts.has(key)),
        template.id,
      ).toEqual([]);
      expect(
        [...described].filter((key) => !used.includes(key)),
        template.id,
      ).toEqual([]);
    }
  });

  it('reads as finished text with only the required answers, and with every answer', () => {
    for (const template of templates) {
      const variables = templateVariables(template);
      const example = (all: boolean) =>
        Object.fromEntries(
          variables
            .filter((item) => (all || !item.optional) && item.type !== 'choice')
            .map((item) => [
              item.key,
              item.type === 'date' ? '2027-03-04' : variablePlaceholder(item),
            ]),
        );
      for (const typed of [example(false), example(true)]) {
        const values = plainTemplateValues(resolveTemplateValues({ variables, typed }));
        const text = JSON.stringify(renderTemplatePayload(template.payload, values, { variables }));
        expect(text, template.id).not.toMatch(/\[\[|\{\{| {2}|—/);
      }
    }
  });
});

describe('event type values', () => {
  it('stays inside the server limits', () => {
    for (const { id, payload, variables = [] } of EVENT_TYPE_TEMPLATES) {
      const length = variables.find((item) => item.key === 'length');
      expect(
        length?.options?.map((item) => item.value),
        id,
      ).toContain(String(payload.durationMinutes));
      expect(length?.defaultValue, id).toBe(String(payload.durationMinutes));
      expect(payload.maxAdvanceDays, id).toBeLessThanOrEqual(365);
      expect(payload.minNoticeMin, id).toBeLessThan(payload.maxAdvanceDays * 1440);
      if (payload.kind === 'interview') expect(payload.location, id).toBe('');
    }
  });

  it('closes the gap an unused part leaves', () => {
    const [template] = EVENT_TYPE_TEMPLATES;
    const input = eventTypeInputFrom(
      { ...template!.payload, title: ' Call ', length: '75', description: 'One  \n\n\n\nTwo\n' },
      'UTC',
    );
    expect(input).toMatchObject({ title: 'Call', description: 'One\n\nTwo', durationMinutes: 75 });
  });

  it('says spans in words', () => {
    expect([minutesText(45), minutesText(90), spanText(240), spanText(2880)]).toEqual([
      '45 min',
      '1 hour 30 min',
      '4 hours',
      '2 days',
    ]);
  });

  it('gives each gap preset its own numbers', () => {
    const rules = BOOKING_RULES_PRESETS.map((preset) => JSON.stringify(preset.rules));
    expect(new Set(rules).size).toBe(rules.length);
  });
});
