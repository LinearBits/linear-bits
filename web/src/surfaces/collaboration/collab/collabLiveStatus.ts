import type { YjsCollabMode, YjsCollabStatus } from './yjs/yjsConfig';

export interface CollabLiveStatusInput {
  mode: YjsCollabMode | undefined;
  synced: boolean;
  status: YjsCollabStatus | undefined;
  transportEnabled: boolean;
  persistenceError?: string | null | undefined;
}

export interface CollabLiveStatus {
  phase: 'unavailable' | 'local' | 'connecting' | 'live' | 'reconnecting' | 'save-issue';
  pill: string;
  title: string;
  body: string;
  footer: string;
  retry: boolean;
}

/**
 * One status line for the study chrome, the Shared Desk, and the idea-board
 * empty state. A configured transport with no room is not "Connecting".
 */
export function collabLiveStatus(input: CollabLiveStatusInput): CollabLiveStatus {
  if (input.persistenceError) {
    return {
      phase: 'save-issue',
      pill: 'Save issue',
      title: 'Saving failed',
      body: input.persistenceError,
      footer: 'Changes are live but saving failed',
      retry: true,
    };
  }
  const mode = input.mode ?? 'off';
  if (mode !== 'transport') {
    if (!input.transportEnabled) {
      return {
        phase: 'unavailable',
        pill: 'Offline',
        title: 'Live board unavailable',
        body: 'Realtime collaboration is not configured for this environment.',
        footer: 'Saved on this device',
        retry: false,
      };
    }
    return {
      phase: 'local',
      pill: 'On this device',
      title: 'No live room yet',
      body: 'Saved on this device until you share.',
      footer: 'Saved on this device until you share',
      retry: false,
    };
  }
  if (!input.synced) {
    if (input.status === 'failed') {
      return {
        phase: 'save-issue',
        pill: 'Offline',
        title: 'Could not connect',
        body: 'The room did not sync. Retry, or keep working on this device.',
        footer: 'Saved on this device until the room syncs',
        retry: true,
      };
    }
    return {
      phase: 'connecting',
      pill: 'Connecting',
      title: 'Connecting to the room',
      body: 'Your work stays on this device until the room syncs.',
      footer: 'Saved on this device until the room syncs',
      retry: false,
    };
  }
  if (input.status === 'connected') {
    return {
      phase: 'live',
      pill: 'Live with group',
      title: 'Live with group',
      body: 'Shared with everyone in this room.',
      footer: 'Shared with everyone in this room',
      retry: false,
    };
  }
  return {
    phase: 'reconnecting',
    pill: 'Reconnecting',
    title: 'Reconnecting',
    body: 'The room dropped. Changes stay in this tab and sync when it returns.',
    footer: 'Reconnecting',
    retry: input.status === 'disconnected' || input.status === 'failed',
  };
}
