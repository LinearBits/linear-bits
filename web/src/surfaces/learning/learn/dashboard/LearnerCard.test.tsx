// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shell/ProfileCharacterAvatar', () => ({
  ProfileCharacterAvatar: ({
    seed,
    hero,
    editable,
  }: {
    seed: string;
    hero?: boolean;
    editable?: boolean;
  }) => (
    <img
      data-testid="portrait"
      data-seed={seed}
      data-hero={hero ? 'true' : undefined}
      data-editable={editable ? 'true' : undefined}
    />
  ),
}));
vi.mock('./city/CompanionPickerDialog', () => ({ CompanionPickerDialog: () => null }));

const { LearnerCard } = await import('./LearnerCard');

const settings = {
  guideId: 'buffer' as const,
  guideVoice: 'coach' as const,
  learnerName: '',
  guideChips: true,
};
const signals = {
  firstRun: false,
  dueCount: 0,
  stepsDone: 1,
  stepsTotal: 3,
  todayMinutes: 20,
  streak: 4,
};

function renderCard(overrides: Partial<Parameters<typeof LearnerCard>[0]> = {}) {
  return render(
    <LearnerCard
      level={7}
      readiness={62}
      companionSettings={settings}
      companionSignals={signals}
      onCompanionSave={vi.fn()}
      hero={null}
      {...overrides}
    />,
  );
}

describe('LearnerCard', () => {
  it('shows the learner’s own account image at hero size when there is one', async () => {
    renderCard({ accountSeed: 'dex' });
    const portrait = await screen.findByTestId('portrait');
    expect(portrait.getAttribute('data-seed')).toBe('dex');
    expect(portrait.getAttribute('data-hero')).toBe('true');
    // With an account behind it, the portrait is also the way to change it.
    expect(portrait.getAttribute('data-editable')).toBe('true');
  });

  it('falls back to the guide’s face — same shape — when there is no account', async () => {
    renderCard();
    const portrait = await screen.findByTestId('portrait');
    expect(portrait.getAttribute('data-seed')).toBe('buffer');
    // Nothing to save to, so the picker is not offered.
    expect(portrait.getAttribute('data-editable')).toBeNull();
  });

  it('demotes the guide to a byline that opens the picker', () => {
    renderCard();
    const byline = screen.getByRole('button', { name: /Guided by Buffer · String Lightworks/ });
    expect(byline.getAttribute('aria-expanded')).toBe('false');
  });

  it('gives the hero the page’s one filled call to action', () => {
    renderCard({
      hero: {
        title: 'Three Sum',
        primaryLabel: 'Start recommended',
        primaryDisabled: false,
        onPrimary: vi.fn(),
      },
    });
    expect(screen.getByText('Next up')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Start recommended/ })).toBeTruthy();
  });

  it('stands the hero down and hosts the welcome during first-run', () => {
    renderCard({ firstRun: true, children: <div data-testid="welcome" /> });
    expect(screen.queryByText('Next up')).toBeNull();
    const card = screen.getByRole('region', { name: 'Your learning' });
    expect(card.contains(screen.getByTestId('welcome'))).toBe(true);
  });

  it('folds the reason and the usefulness question into one disclosure', () => {
    renderCard({
      hero: {
        title: 'Three Sum',
        recommendationId: 'r1',
        reason: 'Matches your goal.',
        reasonCode: 'next_skill',
        feedbackOptions: ['helpful'],
        primaryLabel: 'Start',
        primaryDisabled: false,
        onPrimary: vi.fn(),
        onFeedback: vi.fn(),
      },
    });
    // One summary, not two — the reason and the rating are one conversation.
    expect(screen.getByText('Why this?')).toBeTruthy();
    expect(screen.queryByText('Was this useful?')).toBeNull();
  });
});
