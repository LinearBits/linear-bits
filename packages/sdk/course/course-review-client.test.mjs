import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { studySuiteBar, studyThemeHead } from './course-study-pages.mjs';

const client = readFileSync(new URL('./course-review-client.js', import.meta.url), 'utf8');
const key = 'linearbits:course-study:test';

function page(storage, id) {
  const window = new Window({
    url: 'https://course.test/',
    settings: { enableJavaScriptEvaluation: true },
  });
  Object.defineProperty(window, 'localStorage', { value: storage });
  window.document.body.innerHTML = `<main data-course-id="test">
    <button data-cycle-theme></button>
    <button data-toggle-done="${id}"></button><button data-toggle-notes="${id}"></button>
    <textarea data-note-input="${id}"></textarea></main>`;
  window.eval(client);
  const done = window.document.querySelector('[data-toggle-done]');
  const input = window.document.querySelector('textarea');
  return {
    window,
    done,
    input,
    write(value) {
      input.value = value;
      input.dispatchEvent(new window.Event('input'));
    },
  };
}

describe('published course study pages', () => {
  it.each([false, true])(
    'keeps study link icons and names in both menus (optional tools: %s)',
    (optional) => {
      const { document } = new Window();
      const stats = {
        flashcards: 47,
        examQuestions: 38,
        glossaryTerms: 12,
        bugDrills: optional ? 3 : 0,
        labs: optional ? 2 : 0,
      };
      const data = { courseId: 'test', stats, toolkit: optional ? {} : null };
      document.body.innerHTML = studySuiteBar('topics/arrays.html', data, 'roadmap');
      const menus = document.querySelectorAll('.suite-nav');
      expect(menus.length).toBe(2);
      for (const menu of menus) {
        const links = Array.from(menu.querySelectorAll('a'));
        expect(links.map((link) => link.textContent)).toEqual([
          'Syllabus',
          'Roadmap',
          'Flashcards (47)',
          'Mock Exam (38)',
          'Cheat Sheet',
          'Glossary (12)',
          ...(optional ? ['Bug Clinic (3)', 'Code Labs (2)', 'Workbench'] : []),
        ]);
        expect(menu.querySelector('[aria-current="page"]').getAttribute('href')).toBe(
          '../roadmap.html',
        );
        for (const link of links) {
          expect(link.querySelector('svg[aria-hidden="true"] path')?.getAttribute('d')).toMatch(
            /^M/,
          );
        }
      }
    },
  );

  it('restores the current revision before rendering the stylesheet', () => {
    const script = studyThemeHead('test').match(/<script [^>]+>([\s\S]*)<\/script>/)[1];
    const storage = new Window().localStorage;
    const bootstrap = () => {
      const document = {
        currentScript: { dataset: { courseThemeId: 'test' } },
        documentElement: { dataset: {} },
      };
      runInNewContext(script, { document, localStorage: storage });
      return document.documentElement.dataset.theme;
    };
    storage.setItem(key, JSON.stringify({ theme: 'calm', revision: 'v2' }));
    expect(bootstrap()).toBe('calm');
    const entry = key + ':entry:v2:["theme",""]';
    storage.setItem(entry, '"dark"');
    expect(bootstrap()).toBe('dark');
    storage.setItem(entry, '""');
    expect(bootstrap()).toBeUndefined();
    storage.setItem(entry, '"unsupported"');
    expect(bootstrap()).toBeUndefined();
  });

  it('restores the selected theme, ignores invalid values and follows cleared preferences', () => {
    const storage = new Window().localStorage;
    storage.setItem(key, JSON.stringify({ theme: { invalid: true }, revision: 'v2' }));
    const { window } = page(storage, 'a');
    const root = window.document.documentElement;
    const button = window.document.querySelector('[data-cycle-theme]');
    expect(button.textContent).toBe('Theme: Auto');
    button.click();
    button.click();
    expect(root.dataset.theme).toBe('dark');
    expect(page(storage, 'b').window.document.documentElement.dataset.theme).toBe('dark');
    storage.clear();
    window.dispatchEvent(new window.StorageEvent('storage', { key: null }));
    expect(root.dataset.theme).toBeUndefined();
    expect(button.getAttribute('aria-label')).toBe('Switch theme, Auto');
  });

  it('preserves edits from two independently open chapters and reads legacy notes', () => {
    const storage = new Window().localStorage;
    storage.setItem(key, JSON.stringify({ notes: { legacy: 'earlier note' } }));
    const a = page(storage, 'a');
    const b = page(storage, 'b');
    a.write('from A');
    b.done.click();
    expect(page(storage, 'a').input.value).toBe('from A');
    expect(page(storage, 'b').done.textContent).toContain('Completed');
    expect(page(storage, 'legacy').input.value).toBe('earlier note');
  });

  it('shows when a note could not be saved and clears the notice after retry', () => {
    const backing = new Window().localStorage;
    let fail = true;
    const storage = {
      get length() {
        return backing.length;
      },
      getItem: (k) => backing.getItem(k),
      key: (i) => backing.key(i),
      setItem(k, v) {
        if (fail) throw new Error('quota exceeded');
        backing.setItem(k, v);
      },
    };
    const a = page(storage, 'a');
    a.write('important');
    expect(a.window.document.querySelector('[role="status"]')?.textContent).toMatch(
      /could not save/i,
    );
    fail = false;
    a.write('important edit');
    expect(a.window.document.querySelector('[role="status"]')?.textContent ?? '').not.toMatch(
      /could not save/i,
    );
    expect(page(storage, 'a').input.value).toBe('important edit');
  });
});
