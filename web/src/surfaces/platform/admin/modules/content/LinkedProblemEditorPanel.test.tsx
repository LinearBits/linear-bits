/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ContentAdminModel } from './useContentAdminModel';

/** The suggestion row is unit-tested beside the ML Lab; here only its wiring. */
const suggestions = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }));
vi.mock('@admin/modules/ml/MlTagSuggestions', () => ({
  MlTagSuggestions: (props: { onAdd: (tag: string) => void } & Record<string, unknown>) => {
    suggestions.props = props;
    return (
      <button tabIndex={0} type="button" onClick={() => props.onAdd('two-pointers')}>
        Add suggested tag two-pointers
      </button>
    );
  },
}));
vi.mock('./SolutionEditor', () => ({ SolutionEditor: () => null }));
vi.mock('./AnimationsEditor', () => ({
  AnimationsEditor: () => null,
  animationsError: () => null,
}));
vi.mock('./ExtraEditor', () => ({ ExtraEditor: () => null }));
vi.mock('./QuizEditor', () => ({ QuizEditor: () => null }));
vi.mock('./adminUi', () => ({ SvgPreview: () => null, ViewOnSiteLink: () => null }));

import { LinkedProblemEditorPanel } from './LinkedProblemEditorPanel';

type Draft = ContentAdminModel['problemDraft'];

function modelWith(draft: Partial<Draft>, canEditContent = true) {
  let current = {
    title: 'Container With Most Water',
    difficulty: 'Medium',
    summary: 'Pick two lines that hold the most water.',
    pattern: '',
    visual: '',
    timeComplexity: '',
    spaceComplexity: '',
    narrative: 'Two pointers walk inward.',
    gist: 'Most water between two walls.',
    svg: '',
    icon: '',
    pluginId: '',
    sourceUrl: '',
    tags: 'array',
    solutions: [],
    animations: [],
    extra: '',
    ...draft,
  } as Draft;
  const setProblemDraft = vi.fn((update: Draft | ((d: Draft) => Draft)) => {
    current = typeof update === 'function' ? update(current) : update;
  });
  const model = {
    canEditContent,
    canDeleteContent: false,
    saving: false,
    selection: { kind: 'item', item: { id: 'container-water', published: false } },
    problemDetail: { id: 'container-water', archived: false, quiz: [] },
    setProblemDetail: vi.fn(),
    problemDirty: false,
    problemDraft: current,
    setProblemDraft,
    extraError: null,
    setExtraError: vi.fn(),
    toggleProblemArchive: vi.fn(),
    hardDeleteProblem: vi.fn(),
    saveProblem: vi.fn(),
    registerDirtySource: vi.fn(),
    toast: vi.fn(),
  } as unknown as ContentAdminModel;
  return { model, draft: () => current };
}

afterEach(() => {
  cleanup();
  suggestions.props = null;
});

describe('LinkedProblemEditorPanel tag suggestions', () => {
  it('reads the draft title and prose and appends a picked tag to the field', () => {
    const { model, draft } = modelWith({});
    render(<LinkedProblemEditorPanel model={model} />);

    expect(suggestions.props).toMatchObject({
      title: 'Container With Most Water',
      body: [
        'Pick two lines that hold the most water.',
        'Two pointers walk inward.',
        'Most water between two walls.',
      ],
      tags: 'array',
      disabled: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add suggested tag two-pointers' }));
    expect(draft().tags).toBe('array, two-pointers');
  });

  it('holds suggestions for an operator who cannot edit content', () => {
    const { model } = modelWith({}, false);
    render(<LinkedProblemEditorPanel model={model} />);
    expect(suggestions.props?.disabled).toBe(true);
  });
});
