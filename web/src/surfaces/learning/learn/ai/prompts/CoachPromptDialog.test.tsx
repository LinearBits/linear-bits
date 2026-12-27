// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { PROGRAMMING_LANGUAGE_LABELS } from '@/lib/programmingLanguage';
import { COACH_PROMPTS } from './coachPrompts';
import { COACH_PROMPT_SURFACE, openPromptBlank } from './coachPromptModel';
import { CoachPromptDialog } from './CoachPromptDialog';

const app = vi.hoisted(() => ({ language: 'java' as 'java' | 'python' }));
vi.mock('@/store/user-prefs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/user-prefs')>()),
  useProgrammingLanguage: () => [app.language, vi.fn()],
}));

const library = () => templateLibrary('learn', COACH_PROMPT_SURFACE);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function show() {
  const onInsert = vi.fn<(text: string, blanks: readonly string[]) => void>();
  const onClose = vi.fn();
  const view = render(
    <CoachPromptDialog mode="pick" draft="" onInsert={onInsert} onClose={onClose} />,
  );
  return { onInsert, onClose, ...view };
}

describe('CoachPromptDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTemplateLibrariesForTests();
    app.language = 'java';
  });

  it('follows the language chosen in the app, not the one of the last prompt', () => {
    const review = COACH_PROMPTS.find((prompt) => prompt.id === 'work-out-cost')!;
    const first = show();
    press(new RegExp(`^${review.title}`));
    expect(screen.getByLabelText(/^Language/)).toHaveProperty(
      'value',
      PROGRAMMING_LANGUAGE_LABELS.java,
    );
    type(/^Your code/, 'return 1;');
    press('Put in message');
    expect(first.onInsert).toHaveBeenCalledOnce();
    first.unmount();

    library().save({
      ...review,
      id: undefined,
      title: 'My cost check',
      variables: review.variables?.map((variable) => ({ ...variable, remember: true })),
    });
    library().markUsed(review.id, { language: 'Java' });
    app.language = 'python';
    show();
    for (const title of [review.title, 'My cost check']) {
      press(new RegExp(`^${title}`));
      expect(screen.getByLabelText(/^Language/)).toHaveProperty(
        'value',
        PROGRAMMING_LANGUAGE_LABELS.python,
      );
      press('Back');
    }
  });

  it('keeps pasted code and the search on Back, and asks before Escape drops them', () => {
    const { onClose } = show();
    type(/^Search prompts/, 'time');
    press(/^Work out the time/);
    type(/^Your code/, 'for (;;) {}');
    press('Back');
    expect(screen.getByLabelText('Search prompts')).toHaveProperty('value', 'time');
    press(/^Work out the time/);
    expect(screen.getByLabelText(/^Your code/)).toHaveProperty('value', 'for (;;) {}');
    fireEvent.keyDown(screen.getByLabelText(/^Your code/), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/Your answers will be lost/);
  });

  it('says which blanks an optional answer left in the message', () => {
    library().save({
      title: 'Ask about it',
      payload: { prompt: 'Explain {{topic}} at {{place}}. My code: grid[1]' },
      variables: [
        { key: 'topic', label: 'Topic' },
        { key: 'place', label: 'Place', optional: true },
      ],
    });
    const { onInsert } = show();
    press(/^Ask about it/);
    type(/^Topic/, 'heaps');
    press('Put in message');
    expect(onInsert).toHaveBeenCalledWith('Explain heaps at [[Place]]. My code: grid[1]', [
      '[[Place]]',
    ]);
  });

  it('finds the first open blank and nothing else', () => {
    expect(openPromptBlank('rows[[0]] and [[1, 2]]', ['[[Place]]'])).toBeUndefined();
    expect(openPromptBlank('[[0]] at [[Place]] or [[Time]]', ['[[Time]]', '[[Place]]'])).toEqual({
      text: '[[Place]]',
      name: 'Place',
      at: 9,
    });
  });
});
