import { policyAllows } from '@linearbits/shared/browser/permissionsPolicy';

export function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  return (
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    ) ?? ''
  );
}

/** Human-readable MediaRecorder `error` event. */
export function describeRecorderError(event: unknown): string {
  const err = (event as { error?: { name?: string; message?: string } } | null)?.error;
  const detail = err?.message || err?.name;
  return `Recording stopped after a microphone error${detail ? ` (${detail})` : ''}. The audio captured so far is kept as the take.`;
}

/** Human-readable getUserMedia failure. */
export function describeMicError(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access was blocked. Allow it in the browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No microphone found. Plug one in or pick another input.';
  }
  return 'The microphone could not start. Try again or record beats only.';
}

/**
 * Whether recording can be offered at all. The `microphone` permissions policy
 * belongs in this answer rather than in the failure path: where an embedded
 * document forbids it, getUserMedia logs a policy violation and rejects with
 * NotAllowedError — which describeMicError() reads as "you blocked the mic",
 * sending the user to a browser setting that would not have helped.
 */
export function recorderSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined' &&
    policyAllows('microphone')
  );
}

/** List audio inputs (labels appear once permission has been granted). */
export async function listMicrophones(): Promise<{ deviceId: string; label: string }[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
  } catch {
    return [];
  }
}

/**
 * Suggested filename for a take. Extension and timestamp come from the take
 * itself (not the recorder's current state) so library rows keep the right
 * extension after a reload and multi-take downloads never collide.
 */
export function takeFilename(
  candidate: string | null | undefined,
  mimeType: string,
  createdAt: number,
): string {
  const base =
    (candidate ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-') || 'interview';
  const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
  const d = new Date(createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${base}-recording-${stamp}.${ext}`;
}

export const fmtRecClock = (totalSec: number): string => {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
