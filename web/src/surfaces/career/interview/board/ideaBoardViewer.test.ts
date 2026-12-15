import { describe, expect, it } from 'vitest';
import type { SessionMeta } from '@/lib/session/types';
import {
  OPEN_POLICY,
  STUDIO_ACTION_IDS,
  candidatePolicy,
  candidatePolicyFor,
} from './ideaBoardViewer';

const session = (interview: SessionMeta['interview']) => ({ interview }) as SessionMeta;

describe('board viewer policy', () => {
  it('follows the host settings for a candidate, hiding hints and solutions by default', () => {
    expect(candidatePolicyFor(undefined)).toEqual({
      codeEditable: true,
      hideHints: true,
      hideSolutions: true,
    });
    expect(
      candidatePolicyFor(
        session({ hideHints: false, hideSolutions: false, guestCanEditCode: false }),
      ),
    ).toEqual({ codeEditable: false, hideHints: false, hideSolutions: false });
  });

  it('hands back the same object for the same settings (cards memo on its identity)', () => {
    const settings = { hideHints: true, hideSolutions: false, guestCanEditCode: true };
    expect(candidatePolicyFor(session({ ...settings }))).toBe(
      candidatePolicyFor(session({ ...settings })),
    );
    expect(candidatePolicyFor(undefined)).toBe(candidatePolicyFor(undefined));
    expect(candidatePolicyFor(session({ ...settings }))).not.toBe(
      candidatePolicyFor(session({ ...settings, hideSolutions: true })),
    );
  });

  it('applies only to guests', () => {
    const locked = { codeEditable: false, hideHints: true, hideSolutions: true };
    expect(candidatePolicy({ role: () => 'guest', candidatePolicy: () => locked })).toBe(locked);
    expect(candidatePolicy({ role: () => 'host', candidatePolicy: () => locked })).toBe(
      OPEN_POLICY,
    );
    expect(candidatePolicy({})).toBe(OPEN_POLICY);
  });

  it('names the Studio links a candidate loses with hidden solutions', () => {
    expect([...STUDIO_ACTION_IDS].sort()).toEqual([
      'copy-replay-link',
      'copy-studio-link',
      'open-problem',
      'open-replay',
      'studio',
    ]);
    // A generic copy-link (image, article) is not a Studio link.
    expect(STUDIO_ACTION_IDS.has('copy-link')).toBe(false);
  });
});
