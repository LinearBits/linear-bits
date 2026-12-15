/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { setProgrammingLanguage } from '@/store/user-prefs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  GlobalCodeLanguageSelect,
  resetEnrichmentLookupsForTests,
} from './GlobalCodeLanguageSelect';

const mockGetJobsEnrichmentSummary = vi.fn().mockResolvedValue(null);
const mockAuth = {
  profile: { id: 'candidate-a' },
  loading: false,
  isAnonymous: false,
  identityEpoch: 1,
};

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mockAuth }));

vi.mock('@/platform/api/jobsSummaryApi', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/platform/api/jobsSummaryApi');
  return {
    ...actual,
    getJobsEnrichmentSummary: () => mockGetJobsEnrichmentSummary(),
  };
});

describe('GlobalCodeLanguageSelect', () => {
  beforeEach(() => {
    localStorage.clear();
    resetEnrichmentLookupsForTests();
    mockAuth.profile.id = 'candidate-a';
    mockAuth.identityEpoch = 1;
    setProgrammingLanguage(DEFAULT_PROGRAMMING_LANGUAGE);
    mockGetJobsEnrichmentSummary.mockReset();
    mockGetJobsEnrichmentSummary.mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
  });

  it('offers Java first by default and updates the global preference', () => {
    render(<GlobalCodeLanguageSelect />);

    const select = screen.getByLabelText('Code language') as HTMLSelectElement;
    expect(select.value).toBe('java');
    expect(Array.from(select.options, (option) => option.text)).toEqual(['Java', 'Python', 'Go']);

    fireEvent.change(select, { target: { value: 'python' } });
    expect(select.value).toBe('python');

    cleanup();
    render(<GlobalCodeLanguageSelect />);
    expect((screen.getByLabelText('Code language') as HTMLSelectElement).value).toBe('python');
  });

  it('auto-syncs primary coding language from resume enrichment summary', async () => {
    localStorage.removeItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);
    mockGetJobsEnrichmentSummary.mockResolvedValueOnce({
      smartSearchQuery: 'go backend',
      roleCategory: 'backend',
      country: 'US',
      seniorityLevel: 'senior',
      primaryCodingLanguage: 'go',
    });

    render(<GlobalCodeLanguageSelect />);
    const select = screen.getByLabelText('Code language') as HTMLSelectElement;

    await waitFor(() => {
      expect(select.value).toBe('go');
    });
  });

  it('preserves a manual selection made while resume details are loading', async () => {
    localStorage.removeItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);
    let resolve!: (value: { primaryCodingLanguage: string }) => void;
    mockGetJobsEnrichmentSummary.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<GlobalCodeLanguageSelect />);
    fireEvent.change(screen.getByLabelText('Code language'), { target: { value: 'python' } });
    resolve({ primaryCodingLanguage: 'go' });
    await waitFor(() => expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledOnce());
    expect((screen.getByLabelText('Code language') as HTMLSelectElement).value).toBe('python');
  });

  it('ignores resume details requested by a previous account', async () => {
    localStorage.removeItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);
    let resolve!: (value: { primaryCodingLanguage: string }) => void;
    mockGetJobsEnrichmentSummary.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const view = render(<GlobalCodeLanguageSelect />);
    mockAuth.profile.id = 'candidate-b';
    mockAuth.identityEpoch = 2;
    view.rerender(<GlobalCodeLanguageSelect />);
    resolve({ primaryCodingLanguage: 'go' });
    await waitFor(() => expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText('Code language') as HTMLSelectElement).value).toBe('java');
  });

  it('asks for the resume summary once per account session across remounts', async () => {
    localStorage.removeItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);
    render(<GlobalCodeLanguageSelect />);
    await waitFor(() => expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledOnce());
    cleanup();
    render(<GlobalCodeLanguageSelect />);
    render(<GlobalCodeLanguageSelect />);
    await Promise.resolve();
    expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledOnce();
  });

  it('asks again on the next open after a failed résumé read', async () => {
    localStorage.removeItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);
    mockGetJobsEnrichmentSummary.mockRejectedValueOnce(new Error('offline'));
    render(<GlobalCodeLanguageSelect />);
    await waitFor(() => expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledOnce());
    cleanup();
    mockGetJobsEnrichmentSummary.mockResolvedValueOnce({ primaryCodingLanguage: 'go' });
    render(<GlobalCodeLanguageSelect />);
    await waitFor(() =>
      expect((screen.getByLabelText('Code language') as HTMLSelectElement).value).toBe('go'),
    );
    expect(mockGetJobsEnrichmentSummary).toHaveBeenCalledTimes(2);
  });
});
