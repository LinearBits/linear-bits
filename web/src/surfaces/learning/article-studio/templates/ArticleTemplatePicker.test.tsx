// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { ToastProvider } from '@/shell/ToastProvider';
import { ARTICLE_TEMPLATES } from '../articleStarterTemplates';
import type { ComposerFields } from '../composerModel';
import type { ArticleTemplatePayload } from './articleTemplateModel';
import { ArticleTemplatePicker } from './ArticleTemplatePicker';

const library = () => templateLibrary('learn', 'articles');

function show() {
  const onUse = vi.fn<(fields: ComposerFields, title: string) => void>();
  const onClose = vi.fn();
  render(
    <ToastProvider>
      <ArticleTemplatePicker replaces={false} onUse={onUse} onClose={onClose} />
    </ToastProvider>,
  );
  return { onUse, onClose };
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const saveArticle = (payload: ArticleTemplatePayload, title = 'My layout') =>
  library().save<ArticleTemplatePayload>({ title, payload });

describe('ArticleTemplatePicker', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTemplateLibrariesForTests();
  });

  it('lists an article that was saved without its cast, its cover or its body', () => {
    saveArticle({
      category: 'Systems & mechanisms',
      blocks: [{ type: 'paragraph', content: 'A' }],
    });
    saveArticle({ title: 'Only a title' }, 'My title');
    const { onUse } = show();
    press(/^Yours/);
    expect(screen.getByRole('button', { name: /^My layout/ })).toBeTruthy();
    press(/^My title/);
    press('Start writing');
    expect(onUse.mock.lastCall?.[0]).toMatchObject({ title: 'Only a title' });
  });

  it('makes a structure yours, and an edit keeps its questions, choices and hints', () => {
    const structure = ARTICLE_TEMPLATES.find((item) => item.id === 'study-method')!;
    const { onUse } = show();
    press(`Make ${structure.title} yours`);
    press(/^Yours/);
    press(`Edit ${structure.title}`);
    const editor = within(screen.getByRole('dialog', { name: 'Save as template' }));
    fireEvent.change(editor.getByLabelText(/^Name/), { target: { value: 'My method' } });
    fireEvent.click(editor.getByRole('button', { name: 'Save template' }));

    const [saved] = library().getState().items;
    expect(library().getState().items).toHaveLength(1);
    expect(saved).toMatchObject({
      title: 'My method',
      basedOn: structure.id,
      when: structure.when,
      tags: structure.tags,
      category: structure.category,
      variables: structure.variables,
    });

    press(/^My method/);
    expect(screen.getByLabelText(/^Time each day/)).toHaveProperty('value', '30 minutes');
    type(/^Method/, 'spaced practice');
    type(/^What it is for/, 'explain ten problems');
    press('Start writing');
    expect(onUse.mock.lastCall?.[0]).toMatchObject({
      title: 'Spaced practice in 6 weeks',
      dek: 'A plan of 30 minutes a day, and an honest way to tell whether it is working.',
    });
  });

  it('will not leave a gap a writer put in their own article', () => {
    saveArticle({
      title: 'Notes on caches',
      lead: 'leo',
      support: ['tya'],
      blocks: [{ type: 'paragraph', content: 'This is for {{audience}}.' }],
    });
    library().save({
      ...library().getState().items[0]!,
      variables: [{ key: 'audience', label: 'Who it is for', optional: true }],
    });
    const { onUse } = show();
    press(/^My layout/);
    press('Start writing');
    expect(onUse).not.toHaveBeenCalled();
    const audience = screen.getByLabelText(/^Who it is for/);
    expect(document.activeElement).toBe(audience);
    expect(screen.queryByText('(optional)')).toBeNull();
    expect(screen.getByText('Add who it is for')).toBeTruthy();
    fireEvent.change(audience, { target: { value: 'students' } });
    press('Start writing');
    expect(JSON.stringify(onUse.mock.lastCall?.[0])).toContain('This is for students.');
  });

  it('keeps what was typed and searched for on Back, and asks before it closes', () => {
    const { onClose } = show();
    fireEvent.change(screen.getByLabelText('Search article structures'), {
      target: { value: 'internals' },
    });
    press(/^How it works inside/);
    type(/^Concept/, 'bloom filters');
    press('Back');
    expect(screen.getByLabelText('Search article structures')).toHaveProperty('value', 'internals');
    press(/^How it works inside/);
    expect(screen.getByLabelText(/^Concept/)).toHaveProperty('value', 'bloom filters');
    fireEvent.keyDown(screen.getByLabelText(/^Concept/), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/Your answers will be lost/);
  });
});
