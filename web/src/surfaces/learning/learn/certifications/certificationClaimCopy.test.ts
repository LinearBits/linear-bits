import { describe, expect, it } from 'vitest';
import {
  CERTIFICATION_ATTESTATION_UNAVAILABLE,
  certificationClaimErrorMessage,
} from './certificationClaimCopy';

describe('certificationClaimErrorMessage', () => {
  it('maps standing, auth, and signing failures to plain language', () => {
    expect(certificationClaimErrorMessage(409, 'ignored')).toMatch(/attested solves/);
    expect(certificationClaimErrorMessage(401, 'ignored')).toBe('Sign in and get Pro to claim');
    expect(certificationClaimErrorMessage(402, 'ignored')).toBe(
      'Pro is required to claim this award',
    );
    expect(certificationClaimErrorMessage(503, 'ignored')).toMatch(/signing/);
    expect(certificationClaimErrorMessage(500, 'boom')).toBe('boom');
    expect(certificationClaimErrorMessage(500, undefined)).toBe('Could not claim certification');
  });

  it('tells the learner awards are paused when attestation is off', () => {
    expect(CERTIFICATION_ATTESTATION_UNAVAILABLE).toMatch(/trusted-run verification/);
  });
});
