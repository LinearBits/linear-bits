import { describe, expect, it } from 'vitest';
import {
  inferTemplateVariable,
  movingValueLabel,
  resolveDynamicValue,
  templateLabel,
  templateValueProblem,
  variableChoices,
  variablePlaceholder,
  variableQuickPicks,
  type TemplateVariable,
} from './index';

const NOW = new Date(2026, 11, 26, 9, 30);

describe('ready answers in plain words', () => {
  const EXPECTED: Readonly<Record<string, string>> = {
    '@today': 'Today',
    '@today+0d': 'Today',
    '@today+1d': 'Tomorrow',
    '@today-1d': 'Yesterday',
    '@tomorrow': 'Tomorrow',
    '@today+7d': 'In a week',
    '@today+14d': 'In 2 weeks',
    '@today+30d': 'In 30 days',
    '@today-3d': '3 days ago',
    '@today+1b': 'In 1 working day',
    '@today+3b': 'In 3 working days',
    '@today+1w': 'In a week',
    '@today-2w': '2 weeks ago',
    '@today+1m': 'In a month',
    '@today+6m': 'In 6 months',
    '@today+1y': 'In a year',
    '@next:monday': 'Next Monday',
    '@weekStart': 'Start of week',
    '@weekEnd+1w': 'End of next week',
    '@weekEnd+7d': 'End of next week',
    '@monthStart+1m': 'Start of next month',
    '@monthEnd': 'End of month',
    '@monthEnd-1m': 'End of last month',
    '@monthEnd+2m': 'End of month, 2 months from now',
    '@monthEnd+10d': 'End of month, 10 days from now',
    '@quarterStart': 'Start of quarter',
    '@quarterEnd': 'End of quarter',
    '@quarterEnd+3m': 'End of next quarter',
    '@quarterEnd+1m': 'End of quarter, a month from now',
    '@yearStart+1y': 'Start of next year',
    '@yearEnd': 'End of year',
    '@month': 'This month',
    '@month+1m': 'Next month',
    '@month+3m': 'March 2027',
    '@quarter': 'This quarter',
    '@quarter-3m': 'Last quarter',
    '@year': 'This year',
    '@year+1y': 'Next year',
    '@now': 'Now',
    '@now+30': 'In 30 minutes',
    '@now+60': 'In an hour',
    '@now-120': '2 hours ago',
    '@today+1dT09:00': 'Tomorrow at 9:00',
    '@next:mondayT14:30': 'Next Monday at 14:30',
    '@monthEndT17:00': 'End of month at 17:00',
  };
  const options = Object.keys(EXPECTED).map((value) => ({ value }));
  const labels = Object.values(EXPECTED);

  it('names every moving value the author left without a name', () => {
    for (const type of ['date', 'text', 'choice'] as const) {
      const variable = { key: 'd', label: 'Date', type, options };
      const picks = variableQuickPicks(variable, { now: NOW });
      expect(picks.map((item) => item.label)).toEqual(labels);
      expect(picks.filter((item) => item.value.startsWith('@'))).toEqual([]);
      expect(variableChoices(variable, { now: NOW })).toEqual(picks);
    }
  });

  it('has a name for every edge, name and unit', () => {
    const periods = ['week', 'month', 'quarter', 'year'];
    const bases = [
      '@today',
      ...periods.flatMap((period) => [`@${period}Start`, `@${period}End`]),
      ...periods.slice(1).map((period) => `@${period}`),
    ];
    const offsets = [
      '',
      ...['d', 'b', 'w', 'm', 'y'].flatMap((unit) => [`+1${unit}`, `-40${unit}`]),
    ];
    for (const base of bases) {
      for (const offset of offsets) {
        for (const time of ['', 'T09:00']) {
          const value = `${base}${offset}${time}`;
          if (resolveDynamicValue(value, { now: NOW }) === value) continue;
          expect(movingValueLabel(value, { now: NOW }), value).toMatch(/^[A-Z0-9][^@]+$/);
        }
      }
    }
  });

  it('keeps the author’s name, and leaves other values as they are', () => {
    const variable = {
      key: 'd',
      label: 'D',
      options: [{ value: '@today+7d', label: 'Next pay day' }, { value: '@acme' }, { value: 'X' }],
    };
    expect(variableQuickPicks(variable, { now: NOW }).map((item) => item.label)).toEqual([
      'Next pay day',
      '@acme',
      'X',
    ]);
  });

  it('accepts a moving answer of a choice as the day it stands for', () => {
    const due = {
      key: 'due',
      label: 'Due',
      type: 'choice' as const,
      options: [{ value: '@today' }],
    };
    expect(templateValueProblem(due, '2026-12-26', { now: NOW })).toBeNull();
    expect(templateValueProblem(due, '2026-12-27', { now: NOW })).toBe('Pick one of the choices');
  });

  it('goes by the label a person reads, not by the key behind it', () => {
    const answers = (key: string, label?: string) =>
      variableQuickPicks({ key, label: label ?? templateLabel(key) }).map((item) => item.value);
    expect(answers('terms', 'Conditions')).toEqual([]);
    expect(answers('sale_terms')).toEqual([]);
    expect(inferTemplateVariable('terms', 'Conditions').placeholder).toBeUndefined();
    expect(answers('terms')).toContain('Due in 30 days');
    expect(answers('x', 'Payment terms')).toContain('Due in 30 days');
    expect(inferTemplateVariable('contact_email', 'Where to write').type).toBe('email');
  });

  const picksFor = (label: string, type: TemplateVariable['type'] = 'text') =>
    variableQuickPicks({ key: 'x', label, type }, { now: NOW }).map((item) => item.label);

  it.each([
    ['Team', 'Sales'],
    ['Department', 'Sales'],
    ['The team you want', 'Sales'],
    ['Level', 'Senior'],
    ['Length', '30 minutes'],
    ['Priority', 'High'],
    ['Time zone', 'GMT'],
    ['Date or notice period', '2 weeks'],
    ['Remote, hybrid, or on-site preference', 'Hybrid'],
  ])('offers answers for "%s"', (label, answer) => {
    expect(picksFor(label)).toContain(answer);
  });

  it.each([
    ['How the team changed'],
    ['Specific team challenge'],
    ['Company or team'],
    ['Accurate proficiency level'],
    ['How long you have been here'],
    ['Length and what it covers'],
    ['Start time and time zone'],
    ['Priority from the posting'],
    ['Lead time'],
  ])('offers nothing for "%s", which only shares a word', (label) => {
    expect(picksFor(label)).toEqual([]);
    expect(inferTemplateVariable('x', label).type).toBe('text');
  });

  it('never answers a number with words', () => {
    expect(picksFor('Team', 'number')).toEqual([]);
    expect(variablePlaceholder({ key: 'team', label: 'Team', type: 'number' })).toBe('Team');
    expect(variablePlaceholder({ key: 'fee', label: 'Fee', type: 'money' })).toBe('1,200');
  });

  it('offers days that have been where the question is about the past', () => {
    expect(picksFor('Date it happened', 'date')).toContain('Yesterday');
    expect(picksFor('Received on', 'date')).not.toContain('Tomorrow');
    expect(picksFor('Works here since', 'date')).toEqual([]);
    for (const label of ['Reply by', 'Interview date', 'To be paid by', 'Quotation valid until']) {
      expect(picksFor(label, 'date'), label).toContain('In a week');
    }
  });

  it('keeps an open type for a name that covers more than one thing', () => {
    for (const label of [
      'Email address or form for billing',
      'Specific work sample and link',
      'How many, and what they noticed',
      'Yes, or the price',
      'Actual start date or schedule',
    ]) {
      expect(inferTemplateVariable('x', label).type, label).toBe('text');
    }
  });
});
