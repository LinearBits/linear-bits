/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenProblemCanvasLink } from './OpenProblemCanvasLink';
import { problemStudyCanvasPath } from '@/lib/navigation/problemCanvasUrl';

vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: () => true,
}));

// Provider-less, a signed-in useEntitlements() loads the billing catalog itself.
const canvasPlan = vi.hoisted(() => ({ locked: false, prompt: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: () => ({
    locked: canvasPlan.locked,
    prompt: canvasPlan.prompt,
    planName: 'Pro',
  }),
}));

describe('OpenProblemCanvasLink', () => {
  beforeEach(() => {
    canvasPlan.locked = false;
    canvasPlan.prompt.mockClear();
  });

  it('opens the study canvas in a new tab when the canvas plan is held', () => {
    render(<OpenProblemCanvasLink itemId="two-sum" />);
    const link = screen.getByRole('link', { name: /opens in a new tab/ });
    expect(link.getAttribute('href')).toBe(problemStudyCanvasPath('two-sum'));
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.querySelector('svg.lucide-notebook-tabs')).toBeTruthy();
    expect(link.querySelector('[data-pro-lock]')).toBeNull();
  });

  it.each(['crumb', 'masthead'] as const)(
    'keeps the %s icon, pins the corner lock and prompts instead of opening when locked',
    (variant) => {
      canvasPlan.locked = true;
      const onClick = vi.fn();
      render(<OpenProblemCanvasLink itemId="two-sum" variant={variant} onClick={onClick} />);
      const link = screen.getByRole('link', { name: /comes with Pro \(locked\)$/ });
      expect(link.querySelector('svg.lucide-notebook-tabs')).toBeTruthy();
      expect(link.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      link.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(true);
      expect(canvasPlan.prompt).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(1);
      fireEvent.click(link);
      expect(canvasPlan.prompt).toHaveBeenCalledTimes(2);
    },
  );
});
