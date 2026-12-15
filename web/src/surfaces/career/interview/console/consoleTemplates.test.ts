// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_TEMPLATES,
  applyTemplate,
  deleteTemplate,
  exportTemplateJson,
  getTemplate,
  importTemplateJson,
  listTemplates,
  profileFileName,
  saveTemplate,
} from './consoleTemplates';
import { defaultConsoleConfig, getConsoleConfig, resetConsoleConfig } from './consoleConfig';
import { __resetPrepStoreForTests, getPrepDraft } from '@/store/interview/prepDraftStore';
import { getStudioState, resetLayoutPrefs } from './studioStore';

afterEach(() => {
  localStorage.clear();
  resetConsoleConfig();
  resetLayoutPrefs();
  __resetPrepStoreForTests();
});

describe('console templates', () => {
  it('ships built-in profiles for the common interview shapes', () => {
    const ids = BUILTIN_TEMPLATES.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['frontend-screen', 'system-design', 'behavioral']));
    for (const t of BUILTIN_TEMPLATES) {
      expect(t.builtin).toBe(true);
      expect(t.layout.preset).toBeTruthy();
      expect(t.config.rubricTemplateId).toBeTruthy();
    }
  });

  it('saves, lists, and deletes user templates', () => {
    const saved = saveTemplate({
      id: 'custom-1',
      name: 'My loop',
      layout: { preset: 'split', mutedChannels: [], maximizedKind: null },
      config: defaultConsoleConfig(),
      durationMinutes: 30,
      focus: ['coding'],
    });
    expect(saved.builtin).toBe(false);
    expect(getTemplate('custom-1')?.name).toBe('My loop');
    expect(listTemplates().length).toBe(BUILTIN_TEMPLATES.length + 1);
    deleteTemplate('custom-1');
    expect(getTemplate('custom-1')).toBeUndefined();
  });

  it('applies a profile to the config + layout stores', () => {
    const t = getTemplate('system-design')!;
    applyTemplate(t);
    expect(getConsoleConfig().rubricTemplateId).toBe('system-design');
    expect(getStudioState().layoutPrefs.preset).toBe('board');
  });

  it('applies duration + focus into the prep draft', () => {
    applyTemplate(getTemplate('system-design')!);
    expect(getPrepDraft().durationMinutes).toBe(60);
    expect(getPrepDraft().focus).toEqual(['system-design', 'behavioral']);
  });

  it('round-trips a profile through export + import under a fresh id', () => {
    const t = getTemplate('frontend-screen')!;
    const result = importTemplateJson(exportTemplateJson(t));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.template.id).not.toBe(t.id);
    expect(result.template.builtin).toBe(false);
    expect(result.template.name).toBe(t.name);
    expect(result.template.layout.preset).toBe('code');
    expect(result.template.durationMinutes).toBe(60);
    expect(getTemplate(result.template.id)).toBeTruthy();
  });

  it('imports a bare profile object without the export wrapper', () => {
    const result = importTemplateJson(
      JSON.stringify({
        name: 'Bare',
        layout: { preset: 'split' },
        config: {},
        durationMinutes: 30,
        focus: ['coding'],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.template.layout.preset).toBe('split');
    expect(result.template.durationMinutes).toBe(30);
  });

  it('rejects malformed profile files with a clear error', () => {
    const notJson = importTemplateJson('not json');
    expect(notJson).toEqual({ ok: false, error: 'That file is not valid JSON.' });
    const wrongShape = importTemplateJson(JSON.stringify({ hello: 'world' }));
    expect(wrongShape).toEqual({
      ok: false,
      error: 'That file does not look like a console profile.',
    });
    expect(importTemplateJson(JSON.stringify({ name: 'X', layout: {} })).ok).toBe(false);
    expect(importTemplateJson(JSON.stringify({ name: '  ', layout: {}, config: {} })).ok).toBe(
      false,
    );
    // Nothing malformed gets persisted.
    expect(listTemplates()).toHaveLength(BUILTIN_TEMPLATES.length);
  });

  it('builds a safe download filename', () => {
    expect(profileFileName('Frontend screen')).toBe('frontend-screen-profile.json');
    expect(profileFileName('  ***  ')).toBe('console-profile.json');
  });
});
