/** @vitest-environment happy-dom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InterviewerSet } from './InterviewerSet';
import { draftStore } from './interviewerDraft';

const controls = vi.hoisted(() => ({
  viewerKey: 'account:a',
  pro: true,
  copy: vi.fn(),
  authorize: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/hooks/premiumFeatures', () => ({
  COMPANY_LOOPS: 'company_loops',
  usePremiumFeature: () => ({ resolved: true, allowed: controls.pro }),
}));
vi.mock('./accountSaveMode', () => ({
  useAccountSave: () => ({
    signedIn: true,
    sessionReady: true,
    canAdopt: true,
    viewerKey: controls.viewerKey,
    viewerScope: controls.viewerKey,
  }),
}));
vi.mock('@/content/techSkillsLive', () => ({
  useLiveTechSkills: () => ({
    skills: [
      {
        id: 'redis',
        name: 'Redis',
        interviewAngles: [
          { prompt: 'When does it expire?', notes: 'Private answer' },
          { prompt: 'What if the cache is stale?', notes: 'Private guide' },
        ],
      },
      {
        id: 'python',
        name: 'Python',
        interviewAngles: [{ prompt: 'What is a generator?', notes: 'Private rubric' }],
      },
    ],
  }),
}));
vi.mock('./TechSkillDrills', () => ({
  useTechCopy: () => ({ copy: controls.copy }),
  TechProUpgradeBanner: () => <p>Upgrade to Pro</p>,
}));
vi.mock('@/platform/api/learnQuestionSets', () => ({
  authorizeQuestionSharing: controls.authorize,
  createQuestionSet: controls.create,
}));
vi.mock('@/store/collab', () => ({
  useCollabBridgeStore: () => ({ isHost: false, isCollaborating: false }),
}));

const workspace = () => (
  <InterviewerSet skillIds={['redis', 'python']} questionId="redis-angle-0" />
);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const selectMethod = (value: string) =>
  fireEvent.change(screen.getByLabelText('Method'), { target: { value } });

beforeEach(() => {
  controls.viewerKey = 'account:a';
  controls.pro = true;
  controls.copy.mockResolvedValue(false);
  controls.authorize.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

it('restores private notes and ordered suggestions for just the current account', () => {
  const view = render(workspace());
  expect(screen.getByText('Private answer')).toBeTruthy();
  press('Suggest questions');
  expect(draftStore.read('account:a').map((item) => item.skillId)).toEqual([
    'redis',
    'python',
    'redis',
  ]);
  fireEvent.change(screen.getByLabelText(/Private notes/), {
    target: { value: 'Private notes here' },
  });
  press('Move question 1 down');
  view.unmount();
  const next = render(workspace());
  expect(screen.getByDisplayValue('Private notes here')).toBeTruthy();
  expect(draftStore.read('account:a')[1]?.note).toBe('Private notes here');
  controls.viewerKey = 'account:b';
  next.rerender(workspace());
  expect(screen.queryByDisplayValue('Private notes here')).toBeNull();
  expect(draftStore.read('account:b')).toHaveLength(0);
});

it('checks permission at delivery and preserves the full order in the clipboard fallback', async () => {
  render(workspace());
  press('Suggest questions');
  press('Preview & share');
  selectMethod('copy');
  controls.authorize.mockRejectedValueOnce(new Error('Upgrade required'));
  press('Copy questions');
  expect((await screen.findByRole('alert')).textContent).toBe('Upgrade required');
  expect(controls.copy).not.toHaveBeenCalled();
  press('Copy questions');
  const expected =
    '1. When does it expire?\n\n2. What is a generator?\n\n3. What if the cache is stale?';
  expect((await screen.findByLabelText('Copy this list manually')).textContent).toBe(expected);
  expect(controls.copy).toHaveBeenCalledWith(expected);
  expect(
    within(screen.getByRole('region', { name: 'Prompt preview' })).queryByText('Private answer'),
  ).toBeNull();
});

it('requires a fresh sharing action after upgrade and sends only references and the invited address', async () => {
  controls.pro = false;
  const view = render(workspace());
  press('Add question');
  fireEvent.change(screen.getByLabelText(/Private notes/), { target: { value: 'Secret' } });
  press('Preview & share');
  expect(screen.getByText('Upgrade to Pro')).toBeTruthy();
  controls.pro = true;
  view.rerender(workspace());
  expect(controls.create).not.toHaveBeenCalled();
  selectMethod('take-home');
  fireEvent.change(screen.getByLabelText('Candidate email'), {
    target: { value: 'guest@example.org' },
  });
  controls.create.mockResolvedValue({
    token: 'new-token',
    expiresAt: '2030-01-01T00:00:00Z',
    questions: [{ skillId: 'redis', questionId: 'redis-angle-0', prompt: 'When does it expire?' }],
  });
  press('Create link');
  await waitFor(() =>
    expect(controls.create).toHaveBeenCalledWith({
      title: 'Interview questions',
      mode: 'take-home',
      candidateEmail: 'guest@example.org',
      questions: [{ skillId: 'redis', questionId: 'redis-angle-0' }],
    }),
  );
  expect((await screen.findByLabelText('Share link')).getAttribute('value')).toContain(
    '/learn/questions#new-token',
  );
});
