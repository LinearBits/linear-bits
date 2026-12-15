// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RunActivationFollowupBanner } from './RunStudioBanners';

const base = { nextItemId: 'next-public', nextTitle: 'Next public problem' };

describe('RunActivationFollowupBanner', () => {
  it('says the solve is saved only when a verified pass latched it', () => {
    const { rerender } = render(
      <RunActivationFollowupBanner
        activationFollowup={{ ...base, reviewScheduled: false, solveSaved: false }}
      />,
    );
    expect(screen.queryByText(/verified solve is saved/i)).toBeNull();
    expect(screen.getByText('Nice start.')).toBeTruthy();

    rerender(
      <RunActivationFollowupBanner
        activationFollowup={{ ...base, reviewScheduled: false, solveSaved: true }}
      />,
    );
    expect(screen.getByText('Your verified solve is saved.')).toBeTruthy();

    rerender(
      <RunActivationFollowupBanner
        activationFollowup={{ ...base, reviewScheduled: true, solveSaved: false }}
      />,
    );
    expect(screen.getByText('First review scheduled.')).toBeTruthy();
  });
});
