import { readEnvFlag, readEnvUrl } from '@/lib/env';

/**
 * Feature flags for Yjs canvas collaboration.
 *
 * Transport is ON when `VITE_HOCUSPOCUS_URL` is set. Subdoc transport defaults
 * ON with transport (opt-out with `VITE_YJS_SUBDOC_TRANSPORT=false`).
 *
 * Shadow flags remain opt-in for parity validation without cutting over.
 */
export type YjsCollabMode = 'off' | 'shadow' | 'transport';

export type YjsCollabStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'failed';

export function hocuspocusUrl(): string | undefined {
  const configured = readEnvUrl('VITE_HOCUSPOCUS_URL');
  const raw = configured ?? (import.meta.env.VITE_SINGLE_UNIT === 'true' ? '/collab' : undefined);
  if (!raw) return undefined;
  if (raw.startsWith('/') && typeof window !== 'undefined' && window.location?.host) {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${window.location.host}${raw}`;
  }
  return raw;
}

function isYjsShadowEnabled(): boolean {
  return readEnvFlag('VITE_YJS_SHADOW', false);
}

export function isYjsSubdocShadowEnabled(): boolean {
  return readEnvFlag('VITE_YJS_SUBDOC_SHADOW', false);
}

export function isYjsTransportEnabled(): boolean {
  return !!hocuspocusUrl();
}

export function isYjsSubdocTransportEnabled(): boolean {
  if (!isYjsTransportEnabled()) return false;
  return readEnvFlag('VITE_YJS_SUBDOC_TRANSPORT', true);
}

/** Whether granular canvas edit-ops should be bypassed in favour of Yjs. */
export function yjsCanvasGraphEnabled(): boolean {
  return isYjsTransportEnabled();
}

/** Whether subdoc patch ops should be bypassed in favour of Yjs. */
export function yjsSubdocsEnabled(): boolean {
  return isYjsSubdocTransportEnabled();
}

export function resolveYjsCollabMode(opts: {
  isCollaborating: boolean;
  isHost: boolean;
}): YjsCollabMode {
  if (!opts.isCollaborating) return 'off';
  if (isYjsTransportEnabled()) return 'transport';
  if (isYjsShadowEnabled() && opts.isHost) return 'shadow';
  return 'off';
}
