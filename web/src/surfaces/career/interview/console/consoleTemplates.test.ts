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
  moveLocalProfiles,
  PROFILE_SURFACE,
  profileFileName,
  saveTemplate,
} from './consoleTemplates';
import { defaultConsoleConfig, getConsoleConfig, resetConsoleConfig } from './consoleConfig';
import { __resetPrepStoreForTests, getPrepDraft } from '@/store/interview/prepDraftStore';
import { getStudioState, resetLayoutPrefs } from './studioStore';
import { RUBRIC_TEMPLATES } from './logic/rubricTemplates';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { TEMPLATE_LIMIT, resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';

afterEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  resetAccountSessionForTests();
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
      expect(RUBRIC_TEMPLATES.map((rubric) => rubric.id)).toContain(t.config.rubricTemplateId);
      expect([30, 45, 60, 90]).toContain(t.durationMinutes);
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

describe('profiles saved before the template library', () => {
  const KEY = STORAGE_KEYS.INTERVIEW_CONSOLE_TEMPLATES;
  const row = (id: string, name: string) => ({
    id,
    name,
    layout: { preset: 'code', mutedChannels: [], maximizedKind: null },
    config: { ...defaultConsoleConfig(), rubricTemplateId: 'coding' },
    durationMinutes: 60,
    focus: ['coding'],
  });
  const oldKey = () => JSON.parse(localStorage.getItem(KEY) ?? '[]') as { id: string }[];
  const names = () =>
    listTemplates()
      .slice(BUILTIN_TEMPLATES.length)
      .map((item) => item.name)
      .sort();
  const signIn = (id: string) => publishAccountSession({ id, anonymous: false });
  /** A reload: what is only in memory is gone, storage stays. */
  const nextVisit = () => {
    resetTemplateLibrariesForTests();
    localStorage.setItem(
      KEY,
      JSON.stringify(oldKey().map((item) => ({ ...item, movedIn: undefined }))),
    );
  };

  it('lists a guest’s profiles and leaves them where they are', () => {
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A')]));
    moveLocalProfiles();
    expect(names()).toEqual(['Loop A']);
    expect(oldKey()).toHaveLength(1);
    expect(templateLibrary('learn', PROFILE_SURFACE).getState().items).toHaveLength(0);
  });

  it('moves them once, however often it runs, and keeps the old id working', () => {
    signIn('u1');
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A'), row('tpl2', 'Loop B')]));
    moveLocalProfiles();
    moveLocalProfiles();
    expect(names()).toEqual(['Loop A', 'Loop B']);
    expect(getTemplate('tpl1')?.config.rubricTemplateId).toBe('coding');
    // The old copy stays until a later visit finds the profile in the library.
    expect(oldKey()).toHaveLength(2);

    nextVisit();
    moveLocalProfiles();
    expect(oldKey()).toHaveLength(0);
    expect(names()).toEqual(['Loop A', 'Loop B']);
  });

  it('does not copy one person’s moved profile into the next account on the device', () => {
    signIn('u1');
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A')]));
    moveLocalProfiles();
    nextVisit();
    signIn('u2');
    moveLocalProfiles();
    expect(templateLibrary('learn', PROFILE_SURFACE).getState().items).toHaveLength(0);
  });

  it('does not bring back a moved profile that was deleted', () => {
    signIn('u1');
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A')]));
    moveLocalProfiles();
    const undo = deleteTemplate('tpl1');
    expect(names()).toEqual([]);
    nextVisit();
    moveLocalProfiles();
    expect(names()).toEqual([]);
    undo();
    expect(oldKey()).toHaveLength(0);
  });

  it('moves one again when the library lost it before the next visit', () => {
    signIn('u1');
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A')]));
    moveLocalProfiles();
    for (const key of Object.keys(localStorage)) {
      if (key.includes(PROFILE_SURFACE)) localStorage.removeItem(key);
    }
    nextVisit();
    expect(names()).toEqual(['Loop A']);
    moveLocalProfiles();
    expect(names()).toEqual(['Loop A']);
    expect(templateLibrary('learn', PROFILE_SURFACE).getState().items).toHaveLength(1);
  });

  it('keeps using a profile from this device when the library is full', () => {
    signIn('u1');
    const library = templateLibrary('learn', PROFILE_SURFACE);
    for (let i = 0; i < TEMPLATE_LIMIT; i += 1) library.save({ title: `T${i}`, payload: {} });
    localStorage.setItem(KEY, JSON.stringify([row('tpl1', 'Loop A')]));
    moveLocalProfiles();
    nextVisit();
    moveLocalProfiles();
    expect(oldKey()).toHaveLength(1);
    expect(getTemplate('tpl1')?.name).toBe('Loop A');

    const undo = deleteTemplate('tpl1');
    expect(getTemplate('tpl1')).toBeUndefined();
    undo();
    expect(getTemplate('tpl1')?.name).toBe('Loop A');
  });
});
