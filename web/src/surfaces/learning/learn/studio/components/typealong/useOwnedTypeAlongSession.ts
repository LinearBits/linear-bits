import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  disposeSession,
  ensureSession,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';

const useCommittedLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Own a session only after commit; an abandoned render must not leave one behind. */
export function OwnedTypeAlongSession({
  sessionId,
  inputs,
  children,
}: {
  sessionId: string;
  inputs: TaSessionInputs;
  children: ReactNode;
}): ReactNode {
  const [ownedId, setOwnedId] = useState<string | null>(null);

  // Ownership follows the id; input updates must preserve the active run.
  useCommittedLayoutEffect(() => {
    ensureSession(sessionId, inputs);
    setOwnedId(sessionId);
    return () => disposeSession(sessionId);
  }, [sessionId]);

  useCommittedLayoutEffect(() => {
    if (ownedId === sessionId) ensureSession(sessionId, inputs);
  }, [inputs, ownedId, sessionId]);

  return ownedId === sessionId ? children : null;
}
