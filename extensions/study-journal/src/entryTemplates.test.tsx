// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createPlatformTestWrapper, createTestPlatformHost } from '@linearbits/sdk/testing';
import {
  addEntryTemplate,
  countBlanks,
  ENTRY_TEMPLATES,
  nextBlank,
  withoutUntouchedInvariant,
} from './entryTemplates';
import HomePage from './HomePage';
import { INVARIANT_MAX, TAKEAWAY_MAX } from './journalClient';

const empty = { takeaway: '', invariantNote: '' };
const byId = (id: string) => ENTRY_TEMPLATES.find((template) => template.id === id)!;

describe('entry templates', () => {
  it('ships eight distinct templates that fill cleanly and fit an entry', () => {
    expect(ENTRY_TEMPLATES).toHaveLength(8);
    expect(new Set(ENTRY_TEMPLATES.map((template) => template.id)).size).toBe(8);
    expect(new Set(ENTRY_TEMPLATES.map((template) => template.title)).size).toBe(8);
    for (const template of ENTRY_TEMPLATES) {
      for (const itemId of ['', 'two-sum']) {
        const filled = addEntryTemplate(template, empty, itemId)!;
        expect(filled.takeaway, template.id).not.toMatch(/\{\{|\}\}/);
        expect(countBlanks(filled.takeaway), template.id).toBeGreaterThan(0);
        expect(filled.takeaway.length).toBeLessThan(TAKEAWAY_MAX / 4);
        expect(filled.invariantNote.length).toBeLessThan(INVARIANT_MAX / 4);
      }
    }
  });

  it('names the item, or reads naturally without one', () => {
    expect(addEntryTemplate(byId('key-idea'), empty, ' two-sum ')!.takeaway).toMatch(
      /^The idea behind two-sum: /,
    );
    expect(addEntryTemplate(byId('key-idea'), empty, '')!.takeaway).toMatch(
      /^The idea behind this one: /,
    );
    expect(addEntryTemplate(byId('mistake'), empty, '')!.takeaway).toMatch(/^In this one I /);
  });

  it('goes under what is written and never past the limit', () => {
    const typed = { takeaway: 'My own words.\n', invariantNote: 'lo <= hi' };
    const added = addEntryTemplate(byId('key-idea'), typed, 'two-sum')!;
    expect(added.takeaway.startsWith('My own words.\n\nThe idea behind two-sum: ')).toBe(true);
    expect(added.invariantNote.startsWith('lo <= hi\n\n[[')).toBe(true);
    expect(addEntryTemplate(byId('edge-cases'), typed, 'two-sum')!.invariantNote).toBe('lo <= hi');
    expect(
      addEntryTemplate(byId('key-idea'), { ...empty, takeaway: 'a'.repeat(TAKEAWAY_MAX) }, 'x'),
    ).toBeNull();
  });

  it('finds blanks in order', () => {
    const text = 'a [[time]] b [[space]]';
    expect(nextBlank(text)).toEqual({ start: 2, end: 10 });
    expect(nextBlank(text, 10)).toEqual({ start: 13, end: 22 });
    expect(nextBlank(text, 22)).toBeNull();
  });

  it("leaves a learner's own double brackets alone", () => {
    expect(countBlanks('rows[[0]] and [[1, 2], [3]] in [[time]]')).toBe(1);
    expect(nextBlank('rows[[0]]')).toBeNull();
  });

  it('never makes an ID the subject of a verb, so a plural one reads right too', () => {
    for (const { takeaway } of ENTRY_TEMPLATES) {
      expect(takeaway).not.toMatch(/\{\{item\}\} (is|has|does|works|needs|keeps)\b/);
    }
  });

  it('drops the invariant lines a template added and nobody wrote on', () => {
    const line = byId('key-idea').invariantNote;
    expect(withoutUntouchedInvariant(line)).toBe('');
    expect(withoutUntouchedInvariant(`lo <= hi\n\n${line}`)).toBe('lo <= hi');
    expect(withoutUntouchedInvariant('grid[[0]] is sorted\n')).toBe('grid[[0]] is sorted\n');
    expect(withoutUntouchedInvariant(`Always: ${line}`)).toBe(`Always: ${line}`);
  });
});

describe('using a template in the journal editor', () => {
  const show = async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: { entries: [] },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    const open = await screen.findByRole('button', { name: 'Use a template' });
    return { host, open };
  };
  const field = (name: string) => screen.getByLabelText<HTMLTextAreaElement>(name);
  const selected = (area: HTMLTextAreaElement) =>
    area.value.slice(area.selectionStart, area.selectionEnd);
  const pick = (open: HTMLElement, name: RegExp) => {
    fireEvent.click(open);
    fireEvent.click(
      within(screen.getByRole('list', { name: 'Entry templates' })).getByRole('button', { name }),
    );
  };

  it('keeps typed words, selects the first blank, and undoes in one step', async () => {
    const { open } = await show();
    fireEvent.change(field('Problem or lesson ID'), { target: { value: 'two-sum' } });
    fireEvent.change(field('Key takeaway'), { target: { value: 'My own words.' } });

    pick(open, /^Key idea/);
    expect(field('Key takeaway').value).toMatch(/^My own words\.\n\nThe idea behind two-sum: /);
    await waitFor(() =>
      expect(selected(field('Key takeaway'))).toBe('[[the one fact that makes it work]]'),
    );
    expect(document.activeElement).toBe(field('Key takeaway'));

    fireEvent.click(screen.getByRole('button', { name: 'Undo template' }));
    expect(field('Key takeaway').value).toBe('My own words.');
    expect(field('Loop or structural invariant').value).toBe('');
    expect(field('Problem or lesson ID').value).toBe('two-sum');
  });

  it('walks through the blanks of both fields and starts over', async () => {
    const { open } = await show();
    pick(open, /^Key idea/);
    await waitFor(() =>
      expect(selected(field('Key takeaway'))).toBe('[[the one fact that makes it work]]'),
    );
    const next = screen.getByRole('button', { name: 'Next of 3 blanks' });
    fireEvent.click(next);
    expect(selected(field('Key takeaway'))).toBe('[[the clue in the question]]');
    fireEvent.click(next);
    expect(selected(field('Loop or structural invariant'))).toBe(
      '[[What stays true on every step]]',
    );
    fireEvent.click(next);
    expect(selected(field('Key takeaway'))).toBe('[[the one fact that makes it work]]');
  });

  it('takes Undo away once the learner writes on, so it cannot drop their words', async () => {
    const { open } = await show();
    pick(open, /^Lesson notes/);
    expect(screen.getByRole('button', { name: 'Undo template' })).toBeTruthy();
    fireEvent.change(field('Key takeaway'), { target: { value: 'In my own words: stacks.' } });
    expect(screen.queryByRole('button', { name: 'Undo template' })).toBeNull();
    expect(screen.queryByRole('button', { name: /blank/ })).toBeNull();
  });

  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
  const type = (name: string, value: string) =>
    fireEvent.change(field(name), { target: { value } });

  it('will not save a blank people read back, names it and puts the cursor on it', async () => {
    const { host, open } = await show();
    const notify = vi.spyOn(host, 'notify');
    type('Problem or lesson ID', 'two-sum');
    pick(open, /^Key idea/);
    type(
      'Key takeaway',
      field('Key takeaway').value.replace('[[the one fact that makes it work]]', 'a hash map'),
    );
    save();
    expect(screen.getByRole('alert').textContent).toBe(
      'Fill in or delete the blank “the clue in the question”.',
    );
    expect(document.activeElement).toBe(field('Key takeaway'));
    expect(selected(field('Key takeaway'))).toBe('[[the clue in the question]]');
    expect(notify).not.toHaveBeenCalled();

    type(
      'Key takeaway',
      field('Key takeaway').value.replace('[[the clue in the question]]', 'a pair to find'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    save();
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(screen.getByText(/a pair to find/)).toBeTruthy();
    expect(screen.queryByText(/What stays true on every step/)).toBeNull();
  });

  it('asks about a blank in an invariant the learner started to write', async () => {
    const { host, open } = await show();
    const notify = vi.spyOn(host, 'notify');
    type('Problem or lesson ID', 'two-sum');
    pick(open, /^Key idea/);
    type('Key takeaway', 'A hash map remembers what I have seen.');
    type('Loop or structural invariant', 'seen: [[What stays true on every step]]');
    save();
    expect(screen.getByRole('alert').textContent).toContain('What stays true on every step');
    expect(selected(field('Loop or structural invariant'))).toBe(
      '[[What stays true on every step]]',
    );
    expect(notify).not.toHaveBeenCalled();
  });

  it("saves a learner's own double brackets", async () => {
    const { host } = await show();
    const notify = vi.spyOn(host, 'notify');
    type('Problem or lesson ID', 'spiral-matrix');
    type('Key takeaway', 'Start at grid[[0]] and turn right.');
    save();
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(screen.getByText(/Start at grid\[\[0\]\]/)).toBeTruthy();
  });

  it('says when a template does not fit and changes nothing', async () => {
    const { open } = await show();
    const long = 'a'.repeat(TAKEAWAY_MAX - 5);
    fireEvent.change(field('Key takeaway'), { target: { value: long } });
    pick(open, /^Key idea/);
    expect(screen.getByRole('alert').textContent).toContain('no room left');
    expect(field('Key takeaway').value).toBe(long);
  });
});
