/**
 * @vitest-environment happy-dom
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TemplateDefinition } from '../types';
import {
  RecordTemplateDialog,
  TemplateEditorDialog,
  TemplateFields,
  TemplateGallery,
  TemplateText,
  useLeaveTemplate,
  useTemplateAnswers,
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

  it('shows moving answers in words, and fills in the day', () => {
    const onChange = vi.fn();
    const options = ['@today+7d', '@monthEnd', '@next:monday'].map((value) => ({ value }));
    const longer = ['@today', '@yearEnd', ...options.map((item) => item.value)];
    const { container } = render(
      <TemplateFields
        now={NOW}
        variables={[
          { key: 'a', label: 'Ends', type: 'date', options },
          { key: 'b', label: 'Starts', type: 'choice', options },
          { key: 'c', label: 'Due', type: 'choice', options: longer.map((value) => ({ value })) },
        ]}
        resolved={{}}
        onChange={onChange}
      />,
    );
    expect(container.innerHTML).not.toContain('@');
    const [first, second] = screen.getAllByRole('button', { name: 'In a week' });
    fireEvent.click(first!);
    fireEvent.click(second!);
    fireEvent.change(screen.getByLabelText('Due'), { target: { value: '2026-12-31' } });
    expect(onChange.mock.calls).toEqual([
      ['a', '2027-01-02'],
      ['b', '2027-01-02'],
      ['c', '2026-12-31'],
    ]);
  });

  it('goes back to the app’s value on reset', () => {
    render(<Filler />);
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Role' }));
    expect(screen.getByLabelText<HTMLInputElement>('Role').value).toBe('Designer');
  });

  it('brings the app’s value back after it was cleared', () => {
    render(<Filler />);
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: '' } });
    expect(screen.queryByText('From this job')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Role' }));
    expect(screen.getByLabelText<HTMLInputElement>('Role').value).toBe('Designer');
    fireEvent.change(screen.getByLabelText('Contact'), { target: { value: 'Sara' } });
    fireEvent.change(screen.getByLabelText('Contact'), { target: { value: '' } });
    expect(screen.queryByRole('button', { name: 'Reset Contact' })).toBeNull();
  });

  it('takes any words for a choice that came without its answers', () => {
    const onChange = vi.fn();
    render(
      <TemplateFields
        variables={[{ key: 'plan', label: 'Plan', type: 'choice', options: [] }]}
        resolved={{}}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Plan' }), { target: { value: 'Pro' } });
    expect(onChange).toHaveBeenCalledWith('plan', 'Pro');
  });

  it('keeps an answer in the template it was typed in', () => {
    const letter = (id: string, key: string): TemplateDefinition<TextTemplatePayload> => ({
      id,
      title: id,
      payload: { body: `{{${key}}} {{my_name}}` },
      variables: [
        { key, label: 'Reason' },
        { key: 'my_name', label: 'Your name', remember: true },
      ],
    });
    const { result, rerender } = renderHook(({ template }) => useTemplateDraft(template), {
      initialProps: { template: letter('decline', 'reason') },
    });
    act(() => {
      result.current.setValue('reason', 'We chose someone else');
      result.current.setValue('my_name', 'Mona');
    });
    rerender({ template: letter('leave', 'reason') });
    expect(result.current.values).toEqual({ reason: '', my_name: 'Mona' });
    expect(result.current.render()).toEqual({ body: '[[Reason]] Mona' });
    act(() => result.current.resetValue('my_name'));
    rerender({ template: letter('decline', 'reason') });
    expect(result.current.values).toEqual({ reason: 'We chose someone else', my_name: '' });
    act(() => result.current.resetAll());
    expect(result.current.values).toEqual({ reason: '', my_name: '' });
  });
});

describe('the preview of text with marks', () => {
  const segments = [
    { kind: 'text' as const, text: '# The ' },
    { kind: 'value' as const, key: 'sale', text: 'Winter sale' },
    { kind: 'text' as const, text: '\nUse **' },
    { kind: 'missing' as const, key: 'code', text: '[[Code]]' },
    { kind: 'text' as const, text: '** for C# books.' },
  ];

  it('shows bold words and headings where the marks are applied when sent', () => {
    const { container } = render(<TemplateText formatted segments={segments} />);
    expect(container.textContent).toBe('The Winter sale\nUse Code for C# books.');
    expect(screen.getByText('Winter sale').className).toContain('font-semibold');
    expect(screen.getByText(/for C# books/).className).not.toContain('font-semibold');
  });

  it('keeps a heading mark the email would print', () => {
    const { container } = render(<TemplateText formatted="bold" segments={segments} />);
    expect(container.textContent).toBe('# The Winter sale\nUse Code for C# books.');
  });

  it('leaves the text as written everywhere else', () => {
    const { container } = render(<TemplateText segments={segments} />);
    expect(container.textContent).toBe('# The Winter sale\nUse **Code** for C# books.');
  });
});

describe('leaving a template dialog', () => {
  const onClose = vi.fn();
  function Dialog() {
    const [open, setOpen] = useState(true);
    const answers = useTemplateAnswers();
    const { leave, question } = useLeaveTemplate(answers.answered, onClose);
    return (
      <>
        {open ? <Fields answers={answers} /> : null}
        <button tabIndex={0} onClick={() => setOpen(!open)}>
          Back
        </button>
        <button tabIndex={0} onClick={leave}>
          Close
        </button>
        {question}
      </>
    );
  }
  function Fields({ answers }: { answers: ReturnType<typeof useTemplateAnswers> }) {
    const draft = useTemplateDraft(LETTER, { context: CONTEXT, now: NOW, answers });
    return (
      <TemplateFields
        variables={draft.variables}
        resolved={draft.resolved}
        onChange={draft.setValue}
        onReset={draft.resetValue}
        idPrefix="t"
      />
    );
  }
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const type = (value: string) =>
    fireEvent.change(screen.getByLabelText('Contact'), { target: { value } });
  beforeEach(() => onClose.mockClear());

  it('closes at once when nothing was answered', () => {
    render(<Dialog />);
    press('Close');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks before answers are lost, and finds them again after Back', () => {
    render(<Dialog />);
    type('Mona');
    press('Back');
    press('Close');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Your answers will be lost');
    press('Keep editing');
    expect(screen.queryByRole('alert')).toBeNull();
    press('Back');
    expect(screen.getByLabelText<HTMLInputElement>('Contact').value).toBe('Mona');
    press('Close');
    press('Discard answers');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('does not ask about an answer that was cleared', () => {
    render(<Dialog />);
    type('Mona');
    type('');
    press('Close');
    expect(onClose).toHaveBeenCalledOnce();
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

  it('keeps the search box while it is what hides the rest', () => {
    const props = { onPick: () => undefined };
    const { rerender } = render(<TemplateGallery {...props} templates={many} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'note 2' } });
    rerender(<TemplateGallery {...props} templates={many.slice(0, 3)} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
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

  it('marks one value at a time without joining two of a kind', () => {
    render(
      <TemplateEditorDialog
        open
        onClose={() => undefined}
        onSave={() => undefined}
        parts={parts}
        initial={{ payload: { body: 'From 3 March 2026 to 5 April 2026.' } }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn 3 March 2026 into Date' }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn 5 April 2026 into Date 2' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toBe(
      'From {{date}} to {{date2}}.',
    );
  });

  it('asks before it drops what was typed, and closes at once when nothing was', () => {
    const onClose = vi.fn();
    const dialog = (
      <TemplateEditorDialog
        open
        onClose={onClose}
        onSave={() => undefined}
        parts={parts}
        initial={{ title: 'Note', payload: { body: 'Thank you.' } }}
      />
    );
    const { unmount } = render(dialog);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();

    render(dialog);
    const message = screen.getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(message, { target: { value: 'Thank you, all.' } });
    fireEvent.keyDown(message, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toMatch(/Close without saving/);
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(message.value).toBe('Thank you, all.');
    expect(document.activeElement).toBe(message);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('does not drop the text on a double-click on Cancel or a held Escape', () => {
    const onClose = vi.fn();
    render(
      <TemplateEditorDialog
        open
        onClose={onClose}
        onSave={() => undefined}
        parts={parts}
        initial={{ payload: { body: 'Thank you.' } }}
      />,
    );
    const message = screen.getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(message, { target: { value: 'Thank you, all.' } });

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const place = [...cancel.parentElement!.querySelectorAll('button')].indexOf(
      cancel as HTMLButtonElement,
    );
    fireEvent.click(cancel, { detail: 1 });
    // The button is gone, not renamed under the pointer, and the safe one has the focus.
    expect(cancel.isConnected).toBe(false);
    const keep = screen.getByRole('button', { name: 'Keep editing' });
    expect(document.activeElement).toBe(keep);
    expect(keep.parentElement!.querySelectorAll('button')[place]).toBe(keep);
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }), { detail: 2 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(keep, { detail: 2 });

    for (let press = 0; press < 5; press += 1) {
      fireEvent.keyDown(document.activeElement!, { key: 'Escape', repeat: press > 0 });
    }
    expect(onClose).not.toHaveBeenCalled();
    expect(message.value).toBe('Thank you, all.');
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }), { detail: 1 });
    expect(onClose).toHaveBeenCalledTimes(1);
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
