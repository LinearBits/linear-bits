// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { ToastProvider } from '@/shell/ToastProvider';
import {
  getMultiScratches,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';
import { plainTextFromNoteBlocks } from '@/store/persistence/scratchNoteBlocks';
import { SCRATCH_LIBRARY } from './scratchLibrary';
import { ScratchTemplateGallery } from './ScratchTemplateGallery';
import { SCRATCH_TEMPLATE_SURFACE } from './scratchTemplateModel';

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: true,
    canSave: true,
    savesToAccount: false,
    needsSignIn: false,
    pending: false,
    planUnresolved: false,
    requireAccount: vi.fn(() => true),
  }),
}));

const library = () => templateLibrary('learn', SCRATCH_TEMPLATE_SURFACE);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function show() {
  const onClose = vi.fn();
  render(
    <ToastProvider>
      <ScratchTemplateGallery pane={0} onCreated={vi.fn()} onClose={onClose} />
    </ToastProvider>,
  );
  return onClose;
}

describe('ScratchTemplateGallery', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    resetTemplateLibrariesForTests();
  });

  it('makes a note yours, and an edit keeps its choices, so its checklist still follows them', () => {
    const review = SCRATCH_LIBRARY.find((item) => item.id === 'code-review-list')!;
    show();
    press(`Make ${review.title} yours`);
    press(/^Yours/);
    press(`Edit ${review.title}`);
    const editor = within(screen.getByRole('dialog', { name: 'Save as template' }));
    fireEvent.change(editor.getByLabelText(/^Name/), { target: { value: 'My review' } });
    fireEvent.click(editor.getByRole('button', { name: 'Save template' }));

    const { items } = library().getState();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'My review',
      basedOn: review.id,
      when: review.when,
      tags: review.tags,
      variables: review.variables,
    });

    press(/^My review/);
    fireEvent.change(screen.getByRole('textbox', { name: /^Change/ }), {
      target: { value: 'New menu' },
    });
    press('A screen');
    press('Create note');
    const made = getMultiScratches().find((item) => item.title === 'Review: New menu');
    expect(plainTextFromNoteBlocks(made!.content)).toMatch(/It fits on a phone/);
  });

  it('keeps the answers and the search on Back, and asks before Escape drops them', () => {
    const onClose = show();
    fireEvent.change(screen.getByLabelText('Search pad templates'), { target: { value: 'write' } });
    press(/^Problem write-up/);
    const problem = () => screen.getByRole('textbox', { name: /^Problem/ });
    fireEvent.change(problem(), { target: { value: 'Two Sum' } });
    press('Back');
    expect(screen.getByLabelText('Search pad templates')).toHaveProperty('value', 'write');
    press(/^Problem write-up/);
    expect(problem()).toHaveProperty('value', 'Two Sum');
    fireEvent.keyDown(problem(), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/Your answers will be lost/);
  });
});
