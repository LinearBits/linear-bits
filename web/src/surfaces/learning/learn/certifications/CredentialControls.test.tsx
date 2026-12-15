/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Credential } from '@linearbits/shared/api/credentialsApi';

const api = vi.hoisted(() => ({
  revokeCredential: vi.fn(),
  rotateCredentialSlug: vi.fn(),
  push: vi.fn(),
}));
vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  revokeCredential: api.revokeCredential,
  rotateCredentialSlug: api.rotateCredentialSlug,
}));
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push: api.push }) }));

import { CredentialControls } from './CredentialControls';

const credential = {
  id: 'cred-1',
  subjectKind: 'certification',
  subjectId: 'dsa-foundations',
  status: 'issued',
  publicSlug: 'old-slug',
} as Credential;

describe('CredentialControls', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('issues a new share link and hands back the rotated credential', async () => {
    const rotated = { ...credential, publicSlug: 'new-slug' };
    api.rotateCredentialSlug.mockResolvedValue({ ok: true, status: 200, data: rotated });
    const onRotated = vi.fn();
    render(
      <CredentialControls credential={credential} onRotated={onRotated} onRevoked={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'New share link' }));

    await waitFor(() => expect(onRotated).toHaveBeenCalledWith(rotated));
    expect(api.rotateCredentialSlug).toHaveBeenCalledWith('cred-1');
  });

  it('asks for a second click before revoking', async () => {
    api.revokeCredential.mockResolvedValue({ ok: true, status: 200, data: { status: 'revoked' } });
    const onRevoked = vi.fn();
    render(
      <CredentialControls credential={credential} onRotated={vi.fn()} onRevoked={onRevoked} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    expect(api.revokeCredential).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));

    await waitFor(() =>
      expect(onRevoked).toHaveBeenCalledWith(expect.objectContaining({ status: 'revoked' })),
    );
  });

  it('keeps the award and says why when revoking fails', async () => {
    api.revokeCredential.mockResolvedValue({ ok: false, status: 500, error: 'Server error' });
    const onRevoked = vi.fn();
    render(
      <CredentialControls credential={credential} onRotated={vi.fn()} onRevoked={onRevoked} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));

    await waitFor(() => expect(api.push).toHaveBeenCalledWith('Server error', 'bad'));
    expect(onRevoked).not.toHaveBeenCalled();
  });
});
