/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEffect, type ReactNode } from 'react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  resetBriefGuidedPrefsForTests,
  useBriefGuidedMode,
} from '@/store/user-prefs/briefGuidedPrefs';
import { briefFor } from '@/content/problemBriefs';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { BriefGuidedHint } from './BriefGuidedHint';
import { BriefGuidedToggle } from './BriefGuidedToggle';
import { BriefStatements } from './ProblemBriefBody';

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetBriefGuidedPrefsForTests();
});

function EnableGuide({ children }: { children: ReactNode }) {
  const [, setGuided] = useBriefGuidedMode();
  useEffect(() => {
    setGuided(true);
  }, [setGuided]);
  return <>{children}</>;
}

const HINT_TEXT = 'Tap to circle what matters · use arrow keys to move between words';

describe('BriefGuidedHint', () => {
  it('shows once when Guide is enabled and dismisses permanently', () => {
    render(
      <EnableGuide>
        <BriefGuidedHint />
      </EnableGuide>,
    );
    expect(screen.getByText(HINT_TEXT)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.BRIEF_GUIDED_HINT_SEEN)).toBe('true');

    cleanup();
    render(
      <EnableGuide>
        <BriefGuidedHint />
      </EnableGuide>,
    );
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
  });

  it('hides when Guided mode is off', () => {
    function DisableGuide({ children }: { children: ReactNode }) {
      const [, setGuided] = useBriefGuidedMode();
      useEffect(() => {
        setGuided(false);
      }, [setGuided]);
      return <>{children}</>;
    }
    render(
      <DisableGuide>
        <BriefGuidedHint />
      </DisableGuide>,
    );
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
  });

  it('dismisses when Clear is used from the toggle', () => {
    render(
      <>
        <BriefGuidedToggle itemId="two-sum" />
        <BriefGuidedHint />
      </>,
    );
    expect(screen.getByText(HINT_TEXT)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.BRIEF_GUIDED_HINT_SEEN)).toBe('true');
  });

  it('mounts inside BriefStatements when itemId is set and Guide is on', () => {
    render(
      <EnableGuide>
        <BriefStatements
          itemId="binary-search"
          points={[
            {
              kind: 'description',
              label: 'Description',
              text: 'Find the position of a target value in a sorted array.',
            },
          ]}
        />
      </EnableGuide>,
    );
    expect(screen.getByText(HINT_TEXT)).toBeTruthy();
    expect(screen.getByRole('button', { pressed: true, name: 'target' })).toBeTruthy();
  });

  it('circles constraint chips when Guide is on', () => {
    render(
      <EnableGuide>
        <BriefStatements
          itemId="bounds-demo"
          points={[
            {
              kind: 'description',
              label: 'Description',
              text: 'Find the duplicated value in a sorted array.',
            },
            {
              kind: 'constraints',
              label: 'Constraints',
              text: '1 <= n <= 10^5 · sorted',
              items: ['1 <= n <= 10^5', 'sorted'],
            },
          ]}
        />
      </EnableGuide>,
    );
    const chips = document.querySelectorAll('.problem-brief-bounds__chip .brief-guided-word');
    expect(chips.length).toBe(2);
    expect(document.querySelectorAll('.brief-guided-word--circled').length).toBeGreaterThan(0);
  });

  it('circles typographic bound chips and keeps hyphenated notes clickable', () => {
    render(
      <EnableGuide>
        <BriefStatements
          itemId="group-anagrams"
          points={[
            {
              kind: 'description',
              label: 'Description',
              text: 'Group anagrams.',
            },
            {
              kind: 'constraints',
              label: 'Bounds',
              text: '1 ≤ n ≤ 10⁴ · a–z only',
              items: ['1 ≤ n ≤ 10⁴', 'a–z only'],
            },
            {
              kind: 'notes',
              label: 'Notes',
              text: '26-letter count string is the bucket key.',
            },
          ]}
        />
      </EnableGuide>,
    );

    expect(document.querySelector('code.problem-brief-timeline__code')).toBeNull();
    expect(screen.getByRole('button', { name: 'string' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'bucket' })).toBeTruthy();
    const circledChips = document.querySelectorAll(
      '.problem-brief-bounds__chip .brief-guided-word--circled',
    );
    expect(circledChips.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.brief-guided-word--circled').length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it('seeds circled words on catalog briefs that previously had no Guide marks', () => {
    const ids = [
      'prep-arrays-trap-rain-water',
      'prep-strings-group-anagrams',
      'prep-strings-valid-number',
      'prep-stacks-queues-calculate-postfix',
    ];
    for (const id of ids) {
      const item = catalog.items.find((entry) => entry.id === id);
      expect(item, id).toBeTruthy();
      cleanup();
      resetBriefGuidedPrefsForTests();
      render(
        <EnableGuide>
          <BriefStatements itemId={id} points={briefFor(item!, []).points} />
        </EnableGuide>,
      );
      const words = document.querySelectorAll('button.brief-guided-word');
      const circled = document.querySelectorAll('.brief-guided-word--circled');
      expect(words.length, id).toBeGreaterThan(0);
      expect(circled.length, id).toBeGreaterThanOrEqual(2);
      expect(
        [...words].every((word) => word.classList.contains('nodrag')),
        id,
      ).toBe(true);
    }
  });
});
