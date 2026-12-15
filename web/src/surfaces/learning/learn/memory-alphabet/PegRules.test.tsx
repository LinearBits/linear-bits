/** @vitest-environment happy-dom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { memoryAlphabetRulesDestination } from './drillQuestions';
import { PegRules } from './PegRules';

function renderRules(
  chosenCount: number,
  onAction?: () => void,
  language?: MemoryAlphabetLanguage,
) {
  const rules = <PegRules chosenCount={chosenCount} {...(onAction ? { onAction } : null)} />;
  return render(
    language ? (
      <MemoryAlphabetLocaleProvider language={language}>{rules}</MemoryAlphabetLocaleProvider>
    ) : (
      rules
    ),
  );
}

describe('PegRules', () => {
  it('presents exactly five icon-led, memorable rules', () => {
    renderRules(0);
    const region = screen.getByRole('complementary', { name: 'Memory alphabet rules' });
    const items = within(region).getAllByRole('listitem');

    expect(items).toHaveLength(5);
    expect(within(region).getByText('One peg, one picture')).toBeTruthy();
    expect(within(region).getByText('Test both ways')).toBeTruthy();
    for (const item of items) expect(item.querySelector('[data-rule-icon] svg')).toBeTruthy();
  });

  it.each([
    [0, 'start', 'Choose your first picture', 'Start building'],
    [3, 'unlock', 'Choose 1 more to unlock Drill', 'Continue building'],
    [4, 'practice', '4 pictures are ready to drill', 'Drill this set'],
    [35, 'practice', '35 pictures are ready to drill', 'Drill this set'],
    [36, 'complete', 'Your full alphabet is ready', 'Spell with it'],
  ] as const)(
    'derives the %i-choice next action without stale readiness',
    (chosen, stage, title, action) => {
      const onAction = vi.fn();
      renderRules(chosen, onAction);

      expect(screen.getByText(title)).toBeTruthy();
      expect(screen.getByText(title).closest('[data-stage]')?.getAttribute('data-stage')).toBe(
        stage,
      );
      fireEvent.click(screen.getByRole('button', { name: action }));
      expect(onAction).toHaveBeenCalledOnce();
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(chosen));
    },
  );

  it('clamps invalid counts to the live 0–36 range', () => {
    const { rerender } = renderRules(-8);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');

    rerender(<PegRules chosenCount={80} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('36');
    expect(screen.getByText('Your full alphabet is ready')).toBeTruthy();

    rerender(<PegRules chosenCount={Number.NaN} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  });

  it('does not offer a drill when several pegs share one picture name', () => {
    const onAction = vi.fn();
    render(<PegRules chosenCount={6} readyPictureCount={1} onAction={onAction} />);

    expect(screen.getByText('Choose 3 more to unlock Drill')).toBeTruthy();
    expect(screen.queryByText('Drill this set')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue building' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(memoryAlphabetRulesDestination(6, 1)).toBe('build');
    expect(memoryAlphabetRulesDestination(6, 4)).toBe('drill');
    expect(memoryAlphabetRulesDestination(36, 4)).toBe('spell');
  });

  it('keeps the recommendation visible but non-interactive without a handler', () => {
    renderRules(4);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Drill this set')).toBeTruthy();
  });

  it.each([
    ['es', 'Reglas del alfabeto de memoria', 'Cinco reglas para recordarlo', 'Seguir creando'],
    ['fr', 'Règles de l’alphabet de mémoire', 'Cinq règles pour bien mémoriser', 'Continuer'],
    ['ar', 'قواعد أبجدية الذاكرة', 'خمس قواعد تثبّت الصور', 'تابع البناء'],
  ] as const)('localizes rules and actions accurately in %s', (language, label, title, action) => {
    renderRules(2, vi.fn(), language);
    const region = screen.getByRole('complementary', { name: label });

    expect(within(region).getByRole('heading', { name: title })).toBeTruthy();
    expect(within(region).getByRole('button', { name: action })).toBeTruthy();
    expect(region.getAttribute('dir')).toBe(language === 'ar' ? 'rtl' : 'ltr');
  });

  it('uses shrinkable, wrapping geometry in a narrow rail', () => {
    renderRules(4, vi.fn());
    const region = screen.getByRole('complementary', { name: 'Memory alphabet rules' });
    const list = within(region).getByRole('list');
    const action = within(region).getByRole('button', { name: 'Drill this set' });

    expect(region.style.inlineSize).toBe('100%');
    expect(region.style.minInlineSize).toBe('0');
    expect(list.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(action.style.inlineSize).toBe('100%');
    expect(action.style.whiteSpace).toBe('normal');
  });
});
