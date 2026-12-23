import type * as Y from 'yjs';
import type { CanvasDoc } from '../protocol/collabProtocol';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { CanvasGraph } from './yjsCanvasBinding';
import type { YjsCollabMode, YjsCollabStatus } from './yjsConfig';
import {
  acceptOptionalCollabToken,
  isAdmissionError,
  isEndedError,
  isKickedError,
  isLockedError,
  isTransientMintFailure,
  type MintRefusal,
} from './yjsCollabErrors';

/** Re-mint cadence while the host has not admitted the guest yet. */
export const ADMISSION_RETRY_MS = 5000;
/** Bounded so a guest nobody admits stops asking (~30 minutes of waiting room). */
export const ADMISSION_MAX_RETRIES = 360;
export const HIDDEN_RETRY_GRACE_MS = 30_000;
export const MAX_VISIBLE_CONNECT_ATTEMPTS = 5;
export const LOCKED_RETRY_BASE_MS = 1000;
export const LOCKED_RETRY_MAX_MS = 30_000;
export const LOCKED_MAX_RETRIES = 120;
export const RECOVERY_RETRY_BASE_MS = 500;
export const RECOVERY_RETRY_MAX_MS = 15_000;
export const RECOVERY_MAX_ATTEMPTS = 8;
/** How long a rebuilt connection has to hold before its failures stop counting. */
export const RECOVERY_STABLE_MS = 10_000;

export interface UseYjsCanvasCollabOptions {
  roomId: string | null;
  isCollaborating: boolean;
  isHost: boolean;
  /** Interview invite token — required for guests, who are not the session owner. */
  guestToken?: string;
  /** The host has the interview board locked (guests only). */
  locked?: boolean;
}

export interface UseYjsCanvasCollabResult {
  doc: Y.Doc | null;
  mode: YjsCollabMode;
  status: YjsCollabStatus;
  synced: boolean;
  rejoin: boolean;
  admissionPending: boolean;
  lockPending: boolean;
  kicked: boolean;
  ended: boolean;
  persistenceError: string | null;
  retry: () => void;
  mirrorSnapshots: (canvas: CanvasDoc, subDocs?: Record<string, SubDocSnapshot>) => void;
  writeGraph: (graph: CanvasGraph) => void;
}

export interface CollabTokenResult {
  token?: string;
  optional: boolean;
  refusal?: MintRefusal;
  transient?: boolean;
}

export function createCollabTokenMinter({
  roomId,
  guestToken,
  mode,
  signal,
}: {
  roomId: string;
  guestToken?: string | undefined;
  mode: YjsCollabMode;
  signal: AbortSignal;
}) {
  const requestToken = async (): Promise<CollabTokenResult> => {
    try {
      const { mintCollabToken } = await import('@/platform/api/learningApi');
      if (signal.aborted) return { optional: false };
      const result = await mintCollabToken(roomId, guestToken, signal);
      if (!result.ok) {
        const refusal: MintRefusal | undefined = isEndedError(result.status, roomId)
          ? 'ended'
          : isKickedError(result.status, result.error)
            ? 'kicked'
            : isAdmissionError(result.status, result.error)
              ? 'admission'
              : isLockedError(result.status, result.error)
                ? 'locked'
                : undefined;
        if (refusal) return { optional: false, refusal };
        return isTransientMintFailure(result.status)
          ? { optional: false, transient: true }
          : { optional: false };
      }
      const token = result.data?.token?.trim();
      return {
        ...(token ? { token } : {}),
        optional: acceptOptionalCollabToken(result.data?.optional),
      };
    } catch (err) {
      if (signal.aborted) return { optional: false };
      if (import.meta.env.DEV) {
        console.error('[yjs-collab] collab token mint failed', err);
      }
      reportCrash(err, { where: 'yjs-collab-token-mint', extra: { mode } });
      return { optional: false, transient: true };
    }
  };

  let pendingMint: Promise<CollabTokenResult> | null = null;
  return {
    mintToken: () => {
      if (pendingMint) return pendingMint;
      pendingMint = requestToken().finally(() => {
        pendingMint = null;
      });
      return pendingMint;
    },
    hasPendingMint: () => pendingMint !== null,
  };
}
