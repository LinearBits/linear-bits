import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';

const client = readFileSync(new URL('./course-review-client.js', import.meta.url), 'utf8');
const key = 'linearbits:course-study:test';

function page(storage, id) {
  const window = new Window({ url: 'https://course.test/', settings: { enableJavaScriptEvaluation: true } });
  Object.defineProperty(window, 'localStorage', { value: storage });
  window.document.body.innerHTML = `<main data-course-id="test">
    <button data-toggle-done="${id}"></button><button data-toggle-notes="${id}"></button>
    <textarea data-note-input="${id}"></textarea></main>`;
  window.eval(client);
  const done = window.document.querySelector('[data-toggle-done]');
  const input = window.document.querySelector('textarea');
  return {
    window, done, input,
    write(value) {
      input.value = value;
      input.dispatchEvent(new window.Event('input'));
    },
  };
}

describe('published course study pages', () => {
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
      get length() { return backing.length; },
      getItem: (k) => backing.getItem(k), key: (i) => backing.key(i),
      setItem(k, v) {
        if (fail) throw new Error('quota exceeded');
        backing.setItem(k, v);
      },
    };
    const a = page(storage, 'a');
    a.write('important');
    expect(a.window.document.querySelector('[role="status"]')?.textContent).toMatch(/could not save/i);
    fail = false;
    a.write('important edit');
    expect(a.window.document.querySelector('[role="status"]')?.textContent ?? '').not.toMatch(/could not save/i);
    expect(page(storage, 'a').input.value).toBe('important edit');
  });
});
