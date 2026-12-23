import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * Cross-tab notification that the signed-in identity changed.
 *
 * The session lives in an HttpOnly cookie shared by every tab, but each tab keeps
 * its own in-memory copy of who that is. Without a ping, signing out in one tab
 * left the others rendering the previous user's name and gating premium content
 * on a session that no longer exists.
 *
 * The payload is deliberately empty — receivers re-verify against
 * `/api/auth/me` rather than trusting anything another tab claims.
 */
const CHANNEL = 'linear-pad:auth';
const PING_KEY = STORAGE_KEYS.AUTH_CHANGED_PING;

interface AuthBroadcastState {
  shared: BroadcastChannel | null | undefined;
}

const AUTH_BROADCAST_TOKEN = createRuntimeToken<AuthBroadcastState>('shell/authBroadcast');

function openChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel !== 'function') return null;
  try {
    return new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

/**
 * One channel per runtime (tab), shared by publish and subscribe.
 *
 * A BroadcastChannel never delivers to the object that posted, but it does
 * deliver to *other* objects on the same page — so a publisher with its own
 * instance made the publishing tab re-verify its own change, which for a
 * freshly created guest session raced the very session that triggered it.
 */
function channel(runtime: AppRuntime = currentAppRuntime()): BroadcastChannel | null {
  const state = runtime.get(AUTH_BROADCAST_TOKEN, () => ({ shared: undefined }));
  if (state.shared !== undefined) return state.shared;
  state.shared = openChannel();
  return state.shared;
}

export function publishAuthChanged(runtime: AppRuntime = currentAppRuntime()): void {
  const bc = channel(runtime);
  if (bc) {
    bc.postMessage('changed');
    return;
  }
  // Fallback for browsers without BroadcastChannel: a `storage` event fires in
  // every *other* tab, which is exactly the audience we want. Sending it
  // alongside a delivered BroadcastChannel message would make every receiver
  // re-verify `/api/auth/me` twice for one identity change.
  try {
    localStorage.setItem(PING_KEY, String(Date.now()));
  } catch {
    // Storage blocked and no BroadcastChannel — this tab cannot notify others.
  }
}

export function subscribeAuthChanged(
  onChanged: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const bc = channel(runtime);
  if (bc) {
    bc.addEventListener('message', onChanged);
    // A runtime-owned channel outlives this subscription (publishers share it),
    // so only the listener is detached here; an ad-hoc channel closes with it.
    return () => {
      bc.removeEventListener('message', onChanged);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === PING_KEY) onChanged();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
  };
}
