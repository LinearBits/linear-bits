/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import { CertificatePreviewModal } from './CertificationVisuals';
import type { CertificationStatus } from '@/store/persistence/certifications';

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    userId: 'u1',
    profile: { display_name: 'Nadia Hassan', email: 'nadia@linearbits.com' },
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CertificatePreviewModal', () => {
  it('renders certificate metadata and actions on the left and a print preview column on the right', () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);

    render(
      <CertificatePreviewModal
        status={
          {
            id: 'dsa-foundations',
            title: 'DSA Foundations',
            subtitle: 'Core structures',
            track: 'Core',
            completed: 10,
            total: 10,
            pct: 100,
            earned: true,
          } as unknown as CertificationStatus
        }
        credential={
          {
            id: 'cred-1',
            subjectKind: 'certification',
            subjectId: 'dsa-foundations',
            status: 'issued',
            publicSlug: 'dsa-2026-001',
            issuedAt: '2026-12-01T00:00:00Z',
          } as Credential
        }
        onClose={vi.fn()}
      />,
    );

    const preview = screen.getByRole('region', { name: 'Print preview' });
    expect(preview.textContent).toContain('Certificate of Mastery');
    expect(preview.textContent).toContain('Nadia Hassan');

    fireEvent.click(screen.getByRole('button', { name: 'Print / PDF' }));
    expect(print).toHaveBeenCalledOnce();
  });
});
