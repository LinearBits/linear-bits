import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { connectorPromptAreas, type ConnectorPrompt } from './connectorPrompts';

const prompt = (name: string, source = 'linearbits'): ConnectorPrompt => ({
  source,
  serverName: source,
  name,
  description: name,
});

const ids = (prompts: readonly ConnectorPrompt[], context: 'learn' | 'jobs' | 'erp' | 'general') =>
  connectorPromptAreas(prompts, context).map((area) => area.id);

describe('connector prompts by area', () => {
  it.each([
    ['learn', 'mcp_prompts.go'],
    ['erp', 'mcp_prompts_erp.go'],
  ] as const)('places every %s prompt the server defines', (area, file) => {
    const source = readFileSync(
      new URL(`../../../../../../../backend/internal/app/${file}`, import.meta.url),
      'utf8',
    );
    const names = [...source.matchAll(/^\s*Name: +"([a-z_]+)", +Title:/gm)].map(
      (match) => match[1]!,
    );
    expect(names.length).toBeGreaterThan(3);
    const areas = connectorPromptAreas(
      names.map((name) => prompt(name)),
      'general',
    );
    expect(areas.map((item) => [item.id, item.prompts.length])).toEqual([[area, names.length]]);
  });

  it('puts the area the person is in first', () => {
    const all = [prompt('recall_quiz'), prompt('find_roles'), prompt('overdue_invoices')];
    expect(ids(all, 'general')).toEqual(['learn', 'jobs', 'erp']);
    expect(ids(all, 'erp')).toEqual(['erp', 'learn', 'jobs']);
    expect(ids(all, 'jobs')).toEqual(['jobs', 'learn', 'erp']);
  });

  it('keeps a prompt it does not know, and one from another server that shares a name', () => {
    expect(ids([prompt('brand_new'), prompt('find_roles', 'ext-1')], 'learn')).toEqual([
      'other',
      'external',
    ]);
    expect(ids([prompt('constructor')], 'learn')).toEqual(['other']);
  });
});
