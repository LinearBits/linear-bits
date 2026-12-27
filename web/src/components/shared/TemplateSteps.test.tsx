// @vitest-environment happy-dom
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { TemplateGallery, TemplateText } from '@linearbits/shared/templates/ui';
import { TemplateSteps } from './TemplateSteps';

type Letter = TemplateDefinition<{ readonly text: string }>;

const TEMPLATES: readonly Letter[] = [
  {
    id: 'thanks',
    title: 'Thank you',
    category: 'warm',
    payload: { text: 'Thank you, {{name}}. {{#if place}}See you in {{place}}.{{/if}}' },
    variables: [
      { key: 'name', label: 'Name' },
      { key: 'place', label: 'Place', optional: true },
    ],
  },
  {
    id: 'invite',
    title: 'Invitation',
    category: 'warm',
    payload: { text: '{{name}}, come at {{time}}.' },
    variables: [
      { key: 'name', label: 'Name' },
      {
        key: 'time',
        label: 'Time',
        type: 'choice',
        options: [{ value: 'noon' }, { value: 'six' }],
      },
    ],
  },
  { id: 'plain', title: 'Plain note', category: 'plain', payload: { text: 'Hello.' } },
];

function Letters({
  onUse,
  onClose,
}: {
  readonly onUse?: (text: string) => string | undefined;
  readonly onClose: () => void;
}) {
  const [picked, setPicked] = useState<Letter | null>(null);
  return (
    <TemplateSteps
      title="Pick a letter"
      description="All of them"
      gallery={
        <TemplateGallery<Letter>
          templates={TEMPLATES}
          categories={[
            { id: 'warm', label: 'Warm' },
            { id: 'plain', label: 'Plain' },
          ]}
          onPick={setPicked}
          searchFrom={1}
          searchLabel="Search letters"
        />
      }
      picked={picked}
      fillable={picked}
      remembered={{}}
      nothingToFill="Ready as it is."
      renderPreview={(draft, focusField) => (
        <TemplateText
          segments={draft.segments(picked?.payload.text ?? '')}
          onPickGap={focusField}
        />
      )}
      note="Nothing is sent yet."
      useLabel="Use letter"
      onUse={(draft) => onUse?.(draft.render()?.text ?? '')}
      onBack={() => setPicked(null)}
      onClose={onClose}
    />
  );
}

const show = (onUse?: (text: string) => string | undefined) => {
  const onClose = vi.fn();
  render(<Letters onClose={onClose} {...(onUse ? { onUse } : {})} />);
  return onClose;
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const nameField = () => screen.getByLabelText<HTMLInputElement>(/^Name/);
const type = (value: string) => fireEvent.change(nameField(), { target: { value } });
const pressEscape = () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
const question = () => screen.queryByText(/Your answers will be lost/);

describe('TemplateSteps', () => {
  it('keeps the answers, the search and the filter on Back', () => {
    show();
    fireEvent.change(screen.getByLabelText('Search letters'), { target: { value: 'thank' } });
    press(/^Thank you/);
    expect(screen.queryByRole('searchbox')).toBeNull();
    type('Ada');
    press('Back');
    expect(screen.getByLabelText('Search letters')).toHaveProperty('value', 'thank');
    expect(screen.queryByRole('button', { name: /^Invitation/ })).toBeNull();
    press(/^Thank you/);
    expect(nameField().value).toBe('Ada');
  });

  it('puts the cursor in the first field, and back on the card that was picked', () => {
    show();
    press(/^Thank you/);
    expect(document.activeElement).toBe(nameField());
    press('Back');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Thank you/ }));
    press(/^Plain note/);
    expect(screen.getByText('Ready as it is.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Use letter' }));
  });

  it('closes at once while nothing is typed', () => {
    const onClose = show();
    press(/^Thank you/);
    pressEscape();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks before Escape, the cross or an outside click throws answers away', () => {
    const onClose = show();
    press(/^Thank you/);
    type('Ada');
    pressEscape();
    expect(question()).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep editing' }));
    pressEscape();
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(nameField());

    const [outside, cross] = screen.getAllByRole('button', { name: 'Close dialog' });
    for (const button of [outside!, cross!]) {
      fireEvent.click(button);
      expect(question()).toBeTruthy();
      press('Keep editing');
    }
    expect(onClose).not.toHaveBeenCalled();
    expect(nameField().value).toBe('Ada');

    press('Back');
    pressEscape();
    expect(question()).toBeTruthy();
    press('Discard answers');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps the answers of each template apart, and asks while any of them has one', () => {
    const onClose = show();
    press(/^Invitation/);
    type('Ada');
    press('Back');
    press(/^Thank you/);
    expect(nameField().value).toBe('');
    type('Bob');
    type('');
    pressEscape();
    expect(onClose).not.toHaveBeenCalled();
    expect(question()).toBeTruthy();
    press('Keep editing');
    press('Back');
    press(/^Invitation/);
    expect(nameField().value).toBe('Ada');
  });

  it('names a missing answer, then says why a letter was refused until it changes', () => {
    const onUse = vi.fn((text: string) => (text.includes('Bob') ? 'Not to Bob.' : undefined));
    show(onUse);
    press(/^Thank you/);
    press('Use letter');
    expect(onUse).not.toHaveBeenCalled();
    expect(screen.getByText('Add name')).toBeTruthy();
    expect(document.activeElement).toBe(nameField());
    type('Bob');
    press('Use letter');
    expect(screen.getByRole('alert').textContent).toBe('Not to Bob.');
    type('Ada');
    expect(screen.queryByRole('alert')).toBeNull();
    press('Use letter');
    expect(onUse).toHaveBeenLastCalledWith(expect.stringMatching(/^Thank you, Ada\./));
  });
});
