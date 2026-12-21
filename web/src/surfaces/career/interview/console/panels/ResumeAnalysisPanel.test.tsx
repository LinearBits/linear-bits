// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_RESUME } from '@/lib/resume/experienceQuestions';
import {
  getResumeStudioState,
  resetResumeStudioStoreForTests,
} from '@/surfaces/career/resume/lib/resumeStore';

const mockPatch = vi.fn();
const mockAddToIdeaBoard = vi.fn();
const authState = vi.hoisted(() => ({ role: 'admin', impersonating: false }));

vi.mock('../hostPanel', () => ({
  hostPanel: (_title: string, Comp: unknown) => Comp,
}));

vi.mock('@/lib/navigation/ideaBoardInbox', () => ({
  addToIdeaBoard: (item: unknown) => mockAddToIdeaBoard(item),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    isAnonymous: false,
    userId: 'user-test',
    impersonating: authState.impersonating,
    profile: { id: 'user-test', admin_role: authState.role },
  }),
}));

vi.mock('../consoleConfig', () => ({
  useFeatureEnabled: () => true,
  useConsoleConfig: () => ({ analysisProviderId: 'heuristic' }),
}));

vi.mock('../StudioSessionProvider', () => ({
  useStudioSessionData: () => ({
    questions: [],
  }),
  useStudioSessionActions: () => ({
    patch: mockPatch,
  }),
}));

import {
  computeResumeJdMatch,
  InterviewResumePanelBody,
  resetCandidateResumesForTests,
} from './ResumeAnalysisPanel';
import { toConsoleResumeMapping } from '../analysis/consoleResumeMapping';

describe('ResumeAnalysisPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    resetResumeStudioStoreForTests();
    resetCandidateResumesForTests();
    mockPatch.mockClear();
    mockAddToIdeaBoard.mockClear();
    authState.role = 'admin';
    authState.impersonating = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('converts StudioResumeMapping to console ResumeMapping and computes JD match', () => {
    const converted = toConsoleResumeMapping(SAMPLE_RESUME);
    expect(converted.contact.name).toBe('Alex Rivera');
    expect(converted.skills.length).toBeGreaterThan(0);
    expect(converted.experience.length).toBeGreaterThan(0);

    const match = computeResumeJdMatch(
      SAMPLE_RESUME,
      'Staff Backend Engineer',
      'We need Go, Kafka, PostgreSQL, and GraphQL expertise.',
    );
    expect(match).toBeDefined();
    expect(match?.matchedSkills).toContain('Go');
    expect(match?.missingSkills).toContain('GraphQL');
  });

  it('loads sample resume, renders live JD match and experience questions, and pushes to Question Bank', () => {
    render(<InterviewResumePanelBody />);

    // Load sample resume into the persistent store
    fireEvent.click(screen.getByText('Sample'));

    expect(screen.getByText(/Alex Rivera/)).toBeTruthy();

    // Add all generated questions to Question Bank
    fireEvent.click(screen.getByText('Add all to bank'));
    expect(mockPatch).toHaveBeenCalledTimes(1);

    // Pin brief to IdeaBoard
    fireEvent.click(screen.getByText('Pin brief'));
    expect(mockAddToIdeaBoard).toHaveBeenCalledTimes(1);
  });

  it('explains a term on the résumé and banks a question about it', () => {
    const { container } = render(<InterviewResumePanelBody />);
    fireEvent.click(screen.getByText('Sample'));
    fireEvent.click(container.querySelector('[data-entity-key="Kafka"]') as HTMLElement);

    const card = within(screen.getByRole('dialog', { name: 'About Kafka' }));
    expect(card.getByText('Questions to ask')).toBeTruthy();
    fireEvent.click(card.getAllByRole('button', { name: /^Add question/ })[0] as HTMLElement);
    expect(mockPatch).toHaveBeenCalledWith(
      {
        questions: [
          expect.objectContaining({
            text: expect.stringContaining('Kafka'),
            category: 'technical',
          }),
        ],
      },
      0,
    );
  });

  it("never writes the candidate's résumé or JD into the host's own Resume Studio state", () => {
    render(<InterviewResumePanelBody />);
    fireEvent.click(screen.getByText('Sample'));
    fireEvent.change(screen.getByPlaceholderText(/Paste the job description/), {
      target: { value: 'Go and Kafka' },
    });
    expect(screen.getByText(/Alex Rivera/)).toBeTruthy();
    const own = getResumeStudioState('user-test');
    expect(own.resume).toBeNull();
    expect(own.jobDescription).toBe('');
  });

  it('keeps the embedded analysis closed to customers and impersonated admins', () => {
    authState.role = '';
    const customer = render(<InterviewResumePanelBody />);
    expect(customer.container.textContent).toBe('');
    customer.unmount();

    authState.role = 'admin';
    authState.impersonating = true;
    const impersonated = render(<InterviewResumePanelBody />);
    expect(impersonated.container.textContent).toBe('');
  });

  it('keeps only its own upload and never renders a Jobs résumé picker', () => {
    render(<InterviewResumePanelBody />);
    expect(screen.queryByLabelText('Use a résumé from Jobs')).toBeNull();
    expect(screen.getByText('Upload')).toBeTruthy();
  });
});
