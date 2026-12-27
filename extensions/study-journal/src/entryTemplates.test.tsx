// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createPlatformTestWrapper, createTestPlatformHost } from '@linearbits/sdk/testing';
import { addEntryTemplate, countBlanks, ENTRY_TEMPLATES, nextBlank } from './entryTemplates';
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
      /^two-sum works because /,
    );
    expect(addEntryTemplate(byId('key-idea'), empty, '')!.takeaway).toMatch(
      /^This one works because /,
    );
    expect(addEntryTemplate(byId('mistake'), empty, '')!.takeaway).toMatch(/^In this one I /);
  });

  it('goes under what is written and never past the limit', () => {
    const typed = { takeaway: 'My own words.\n', invariantNote: 'lo <= hi' };
    const added = addEntryTemplate(byId('key-idea'), typed, 'two-sum')!;
    expect(added.takeaway.startsWith('My own words.\n\ntwo-sum works')).toBe(true);
    expect(added.invariantNote.startsWith('lo <= hi\n\n[[')).toBe(true);
    expect(addEntryTemplate(byId('edge-cases'), typed, 'two-sum')!.invariantNote).toBe('lo <= hi');
    expect(
      addEntryTemplate(byId('key-idea'), { ...empty, takeaway: 'a'.repeat(TAKEAWAY_MAX) }, 'x'),
    ).toBeNull();
  });

  it('finds blanks in order', () => {
    const text = 'a [[one]] b [[two]]';
    expect(nextBlank(text)).toEqual({ start: 2, end: 9 });
    expect(nextBlank(text, 9)).toEqual({ start: 12, end: 19 });
    expect(nextBlank(text, 19)).toBeNull();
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
    expect(field('Key takeaway').value).toMatch(/^My own words\.\n\ntwo-sum works because/);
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

  it('says when a template does not fit and changes nothing', async () => {
    const { open } = await show();
    const long = 'a'.repeat(TAKEAWAY_MAX - 5);
    fireEvent.change(field('Key takeaway'), { target: { value: long } });
    pick(open, /^Key idea/);
    expect(screen.getByRole('alert').textContent).toContain('no room left');
    expect(field('Key takeaway').value).toBe(long);
  });
});
