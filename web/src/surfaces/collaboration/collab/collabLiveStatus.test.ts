import { describe, expect, it } from 'vitest';
import { collabLiveStatus } from './collabLiveStatus';

describe('collab live status', () => {
  it('does not say a missing room is connecting', () => {
    const local = collabLiveStatus({
      mode: 'off',
      synced: false,
      status: 'idle',
      transportEnabled: true,
    });
    expect(local.pill).toBe('On this device');
    expect(local.title).toBe('No live room yet');
    expect(local.footer).toBe('Saved on this device until you share');
    expect(local.pill).not.toBe('Connecting');
  });

  it('says the room is connecting only while transport is unsynced', () => {
    const connecting = collabLiveStatus({
      mode: 'transport',
      synced: false,
      status: 'connecting',
      transportEnabled: true,
    });
    expect(connecting.title).toBe('Connecting to the room');
    expect(connecting.pill).toBe('Connecting');
    const live = collabLiveStatus({
      mode: 'transport',
      synced: true,
      status: 'connected',
      transportEnabled: true,
    });
    expect(live.pill).toBe('Live with group');
    expect(live.footer).toBe('Shared with everyone in this room');
  });

  it('keeps a retry when saving or the first sync fails', () => {
    expect(
      collabLiveStatus({
        mode: 'transport',
        synced: false,
        status: 'failed',
        transportEnabled: true,
      }).retry,
    ).toBe(true);
    expect(
      collabLiveStatus({
        mode: 'transport',
        synced: true,
        status: 'connected',
        transportEnabled: true,
        persistenceError: 'Storage unavailable',
      }).pill,
    ).toBe('Save issue');
  });
});
