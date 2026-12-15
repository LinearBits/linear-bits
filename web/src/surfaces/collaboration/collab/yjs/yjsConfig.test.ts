import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

describe('yjsConfig', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_HOCUSPOCUS_URL', '');
    vi.stubEnv('VITE_SINGLE_UNIT', '');
    vi.stubEnv('VITE_YJS_SUBDOC_TRANSPORT', '');
    vi.stubEnv('VITE_YJS_SHADOW', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('disables transport without a Hocuspocus URL', async () => {
    const { isYjsTransportEnabled, yjsCanvasGraphEnabled } = await import('./yjsConfig');
    expect(isYjsTransportEnabled()).toBe(false);
    expect(yjsCanvasGraphEnabled()).toBe(false);
  });

  it('enables transport when Hocuspocus URL is set', async () => {
    vi.stubEnv('VITE_HOCUSPOCUS_URL', 'ws://localhost:1234');
    const { isYjsTransportEnabled, isYjsSubdocTransportEnabled } = await import('./yjsConfig');
    expect(isYjsTransportEnabled()).toBe(true);
    expect(isYjsSubdocTransportEnabled()).toBe(true);
  });

  it('resolves transport mode when collaborating', async () => {
    vi.stubEnv('VITE_HOCUSPOCUS_URL', 'wss://hp.example');
    const { resolveYjsCollabMode } = await import('./yjsConfig');
    expect(resolveYjsCollabMode({ isCollaborating: true, isHost: false })).toBe('transport');
    expect(resolveYjsCollabMode({ isCollaborating: false, isHost: true })).toBe('off');
  });

  it('falls back to shadow mode when transport is off', async () => {
    vi.stubEnv('VITE_YJS_SHADOW', 'true');
    const { resolveYjsCollabMode } = await import('./yjsConfig');
    expect(resolveYjsCollabMode({ isCollaborating: true, isHost: true })).toBe('shadow');
    expect(resolveYjsCollabMode({ isCollaborating: true, isHost: false })).toBe('off');
  });

  it('resolves same-origin /collab to ws(s)://host/collab in browser single-unit mode', async () => {
    vi.stubEnv('VITE_SINGLE_UNIT', 'true');
    vi.stubGlobal('window', { location: { protocol: 'https:', host: 'app.example.com' } });
    const { hocuspocusUrl, isYjsTransportEnabled } = await import('./yjsConfig');
    expect(isYjsTransportEnabled()).toBe(true);
    expect(hocuspocusUrl()).toBe('wss://app.example.com/collab');
    vi.unstubAllGlobals();
  });
});
