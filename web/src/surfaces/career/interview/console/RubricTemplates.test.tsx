/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { RubricTemplates } from './RubricTemplates';
import { findRubricTemplate, useRubricTemplates } from './logic/rubricLibrary';
import type { TemplatesMode } from '../templates/RowTemplates';

const push = vi.fn();
const onUse = vi.fn();
const onClose = vi.fn();

afterEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  push.mockReset();
  onUse.mockReset();
  onClose.mockReset();
});

function Pickable() {
  const { saved } = useRubricTemplates();
  return <output>{saved.map((item) => item.label).join('|')}</output>;
}

function open(mode: TemplatesMode, current?: { label: string; weight: number }[]) {
  return render(
    <ToastContext.Provider value={{ push }}>
      <Pickable />
      <RubricTemplates
        mode={mode}
        activeId="balanced"
        current={current ? { criteria: current } : undefined}
        onUse={onUse}
        onClose={onClose}
      />
    </ToastContext.Provider>,
  );
}

const type = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

describe('RubricTemplates', () => {
  it('uses a built-in scorecard by id', () => {
    open('browse');
    fireEvent.click(screen.getByRole('button', { name: 'Backend and API' }));
    expect(onUse).toHaveBeenCalledWith('backend-api');
    expect(onClose).toHaveBeenCalled();
  });

  it('writes a scorecard that every picker then offers', () => {
    open('browse');
    fireEvent.click(screen.getByRole('button', { name: 'New scorecard' }));
    type(/^Name/, 'Platform team');
    fireEvent.click(screen.getByRole('button', { name: /Next: Criteria/i }));
    type('Criterion 1 name', 'Reads the runbook');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Criterion 1 weight' }), {
      target: { value: '4' },
    });
    type('Criterion 1 example evidence', 'Opened it before typing');
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    const card = screen.getByRole('button', { name: 'Platform team' });
    fireEvent.click(card);
    const saved = findRubricTemplate(onUse.mock.calls[0]![0] as string);
    expect(saved.criteria).toEqual([
      { label: 'Reads the runbook', weight: 4, lookFor: 'Opened it before typing' },
    ]);
  });

  it('saves the criteria on screen as a template, and refuses two with one name', () => {
    open('save', [
      { label: 'Ownership', weight: 3 },
      { label: 'Impact', weight: 1 },
    ]);
    type(/^Name/, 'Our behavioral');
    fireEvent.click(screen.getByRole('button', { name: /Next: Criteria/i }));
    type('Criterion 2 name', 'Ownership');
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(screen.getByRole('alert').textContent).toContain('same name');
    expect(onClose).not.toHaveBeenCalled();

    type('Criterion 2 name', 'Reach');
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('output')?.textContent).toBe('Our behavioral');
  });

  it('edits, copies and deletes with Undo', () => {
    open('browse');
    fireEvent.click(screen.getByRole('button', { name: 'Make Sales yours' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Sales' }));
    const editor = screen.getByRole('dialog', { name: 'Edit scorecard' });
    fireEvent.change(within(editor).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Enterprise sales' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: /Next: Criteria/i }));
    fireEvent.click(within(editor).getByRole('button', { name: 'Move criterion 1 down' }));
    fireEvent.click(within(editor).getByRole('button', { name: 'Save template' }));
    expect(document.querySelector('output')?.textContent).toBe('Enterprise sales');

    fireEvent.click(screen.getByRole('button', { name: 'Enterprise sales' }));
    const id = onUse.mock.calls[0]![0] as string;
    expect(findRubricTemplate(id).criteria[0]?.label).toBe('Listening');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Enterprise sales' }));
    // A session that still names the deleted template reads as the balanced scorecard.
    expect(findRubricTemplate(id).id).toBe('balanced');
    act(() => push.mock.calls.at(-1)![2].onClick());
    expect(findRubricTemplate(id).label).toBe('Enterprise sales');
  });
});
