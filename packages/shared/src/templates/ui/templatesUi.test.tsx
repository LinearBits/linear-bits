/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TemplateDefinition } from '../types';
import {
  RecordTemplateDialog,
  TemplateEditorDialog,
  TemplateFields,
  TemplateGallery,
  TemplateText,
  useTemplateDraft,
  type TextTemplatePayload,
} from './index';

afterEach(cleanup);

const LETTER: TemplateDefinition<TextTemplatePayload> = {
  id: 'letter',
  title: 'Follow-up',
  category: 'mail',
  payload: {
    subject: 'About {{role}}',
    body: 'Hi {{contact}},{{#if tone is "warm"}} hope you are well.{{/if}} See you {{day}}.',
  },
  variables: [
    {
      key: 'tone',
      label: 'Tone',
      type: 'choice',
      defaultValue: 'plain',
      options: [
        { value: 'plain', label: 'Plain' },
        { value: 'warm', label: 'Warm' },
      ],
    },
    { key: 'day', label: 'Day', type: 'date' },
  ],
};
const NOW = new Date(2026, 11, 26);
const CONTEXT = { role: 'Designer' };

function Filler({ onRender }: { onRender?: (payload: TextTemplatePayload) => void }) {
  const draft = useTemplateDraft(LETTER, { context: CONTEXT, now: NOW });
  return (
    <>
      <TemplateFields
        idPrefix="f"
        now={NOW}
        variables={draft.variables}
        resolved={draft.resolved}
        onChange={draft.setValue}
        onReset={draft.resetValue}
        contextLabel="From this job"
      />
      <TemplateText
        segments={draft.segments(LETTER.payload['body'] ?? '')}
        onPickGap={(key) => document.getElementById(`f-${key}`)?.focus()}
      />
      <output>{draft.unfinished.map((item) => item.key).join()}</output>
      <button tabIndex={0} type="button" onClick={() => onRender?.(draft.render())}>
        Finish
      </button>
    </>
  );
}

describe('filling a template', () => {
  it('fills what the app knows, offers ready answers and updates the preview', () => {
    const onRender = vi.fn();
    render(<Filler onRender={onRender} />);
    expect(screen.getByLabelText<HTMLInputElement>('Role').value).toBe('Designer');
    expect(screen.getByText('From this job')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('day,contact');

    fireEvent.click(screen.getByRole('button', { name: 'Warm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tomorrow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add contact' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Contact'));
    fireEvent.change(screen.getByLabelText('Contact'), { target: { value: 'Sara' } });
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onRender).toHaveBeenCalledWith({
      subject: 'About Designer',
      body: 'Hi Sara, hope you are well. See you December 27, 2026.',
    });
  });

  it('goes back to the app’s value on reset', () => {
    render(<Filler />);
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Role' }));
    expect(screen.getByLabelText<HTMLInputElement>('Role').value).toBe('Designer');
  });
});

describe('gallery', () => {
  const many = Array.from({ length: 8 }, (_, index) => ({
    id: `t${index}`,
    title: `Note ${index}`,
    category: index % 2 ? 'odd' : 'even',
    payload: { body: `Text ${index} for {{name}}` },
  }));

  it('searches, filters and clears', () => {
    render(
      <TemplateGallery
        templates={many}
        onPick={() => undefined}
        categories={[
          { id: 'even', label: 'Even' },
          { id: 'odd', label: 'Odd' },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Odd/ }));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'note 2' } });
    expect(screen.getByText('No templates match.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all templates' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
  });

  it('offers edit and delete only on the person’s own templates', () => {
    const onPick = vi.fn();
    const onDelete = vi.fn();
    const onStar = vi.fn();
    render(
      <TemplateGallery
        templates={many}
        savedIds={new Set(['t0'])}
        stars={new Set(['t1'])}
        onStar={onStar}
        onPick={onPick}
        onDelete={onDelete}
      />,
    );
    const [first, second] = screen.getAllByRole('listitem');
    fireEvent.click(within(first!).getByRole('button', { name: 'Delete Note 0' }));
    expect(onDelete).toHaveBeenCalledWith(many[0]);
    expect(within(second!).queryByRole('button', { name: /Delete/ })).toBeNull();
    fireEvent.click(within(second!).getByRole('button', { name: 'Star Note 1' }));
    expect(onStar).toHaveBeenCalledWith(many[1], false);
    fireEvent.click(within(second!).getByRole('button', { name: 'Note 1' }));
    expect(onPick).toHaveBeenCalledWith(many[1]);
  });
});

describe('making a template', () => {
  const parts = [
    { key: 'subject', label: 'Subject' },
    { key: 'body', label: 'Message', multiline: true },
  ];

  it('turns the words that change into variables and saves them', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <TemplateEditorDialog
        open
        onClose={onClose}
        onSave={onSave}
        parts={parts}
        known={{ company: 'Northwind' }}
        initial={{ payload: { subject: 'Northwind', body: 'Hi Sara,\nPay $900 to Northwind.' } }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn Northwind into Company' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toContain('{{company}}');
    fireEvent.click(screen.getByRole('button', { name: 'Mark all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(screen.getByText('Name the template')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Payment' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    const saved = onSave.mock.calls[0]?.[0];
    expect(saved.title).toBe('Payment');
    expect(saved.payload).toEqual({
      subject: '{{company}}',
      body: 'Hi {{contact}},\nPay {{amount}} to {{company}}.',
    });
    expect(saved.variables.map((item: { key: string }) => item.key).sort()).toEqual([
      'amount',
      'company',
      'contact',
    ]);
  });

  it('does not submit the form it was opened from', async () => {
    const behind = vi.fn();
    const onSave = vi.fn();
    render(
      <form onSubmit={behind}>
        <TemplateEditorDialog
          open
          onClose={() => undefined}
          onSave={onSave}
          parts={parts}
          initial={{ title: 'Note', payload: { body: 'Thank you.' } }}
        />
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(behind).not.toHaveBeenCalled();
  });

  it('adds a new variable and shows why a save failed', async () => {
    render(
      <TemplateEditorDialog
        open
        onClose={() => undefined}
        onSave={() => {
          throw new Error('No room left.');
        }}
        parts={parts}
        initial={{ title: 'Note', payload: { body: 'Start: ' } }}
      />,
    );
    fireEvent.change(screen.getByLabelText('New variable name'), {
      target: { value: 'Start date' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Insert' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toBe(
      'Start: {{start_date}}',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect((await screen.findByRole('alert')).textContent).toBe('No room left.');
  });
});

describe('keeping a form as a template', () => {
  it('saves only the values left ticked and does not submit the form behind it', () => {
    const onSave = vi.fn();
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <RecordTemplateDialog
          open
          noun="product"
          onClose={() => undefined}
          onSave={onSave}
          fields={[
            { key: 'name', label: 'Name', display: 'Tea', keep: false },
            { key: 'unit', label: 'Unit', display: 'Box', keep: true },
            { key: 'vat', label: 'VAT', display: '14%', keep: true },
          ]}
        />
      </form>,
    );
    fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Drinks' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /VAT/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(onSave).toHaveBeenCalledWith({ title: 'Drinks', keys: ['unit'] });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
