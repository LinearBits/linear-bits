import { useEffect, useRef, useState } from 'react';
import { RotateCcwIcon, ShieldXIcon } from 'lucide-react';
import {
  revokeCredential,
  rotateCredentialSlug,
  type Credential,
} from '@linearbits/shared/api/credentialsApi';
import { Button } from '@linearbits/shared/ui/formControls';
import { useToast } from '@/shell/ToastProvider';

const CONFIRM_MS = 4000;

/**
 * Owner controls for a claimed award: issue a fresh share link (old links stop
 * resolving) or revoke it (the public verify page then says so).
 */
export function CredentialControls({
  credential,
  onRotated,
  onRevoked,
}: {
  credential: Credential;
  onRotated: (next: Credential) => void;
  onRevoked: (revoked: Credential) => void;
}) {
  const { push } = useToast();
  const [busy, setBusy] = useState<'rotate' | 'revoke' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const confirmTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
    },
    [],
  );

  const rotate = async () => {
    setBusy('rotate');
    const result = await rotateCredentialSlug(credential.id);
    setBusy(null);
    if (!result.ok) {
      push(result.error || 'The link could not be replaced. Try again.', 'bad');
      return;
    }
    onRotated(result.data);
    push('New share link ready. Links you shared before no longer open.', 'good');
  };

  const revoke = async () => {
    if (!confirming) {
      setConfirming(true);
      confirmTimer.current = window.setTimeout(() => setConfirming(false), CONFIRM_MS);
      return;
    }
    setConfirming(false);
    setBusy('revoke');
    const result = await revokeCredential(credential.id);
    setBusy(null);
    if (!result.ok) {
      push(result.error || 'The award could not be revoked. Try again.', 'bad');
      return;
    }
    onRevoked({ ...credential, status: 'revoked', revokedAt: new Date().toISOString() });
    push('Award revoked. Its verify page now reports it revoked.', 'good');
  };

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Manage this award"
      role="group"
    >
      <Button
        size="xs"
        variant="quiet"
        loading={busy === 'rotate'}
        disabled={busy !== null}
        onClick={() => void rotate()}
      >
        <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden />
        New share link
      </Button>
      <Button
        size="xs"
        variant="danger"
        loading={busy === 'revoke'}
        disabled={busy !== null}
        onClick={() => void revoke()}
        aria-live="polite"
      >
        <ShieldXIcon className="h-3.5 w-3.5" aria-hidden />
        {confirming ? 'Confirm revoke' : 'Revoke'}
      </Button>
    </div>
  );
}
