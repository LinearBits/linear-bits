import { describe, expect, it } from 'vitest';
import type { SessionMeta } from '@/lib/session/types';
import {
  buildCanvasRoomState,
  buildRoomEnvelope,
  buildSessionRoomState,
  extractSessionMeta,
  publicSessionMeta,
} from './roomState';
import type { CanvasDoc } from '@/surfaces/collaboration/collab/protocol/collabProtocol';

const hostSession: SessionMeta = {
  kind: 'interview',
  activeProblemId: 'two-sum',
  sessionId: 'sess-1',
  guestToken: 'super-secret-invite-token',
  interview: { hideHints: true, hideSolutions: true },
};

const emptyCanvas: CanvasDoc = {
  v: 1,
  rev: 1,
  nodes: [],
  edges: [],
  removedPanels: [],
  removedEdges: [],
  comments: [],
};

describe('publicSessionMeta', () => {
  it('strips the guest invite token but keeps the session id', () => {
    const meta = publicSessionMeta(hostSession);
    expect(meta.guestToken).toBeUndefined();
    expect(meta.sessionId).toBe('sess-1');
    expect(meta.activeProblemId).toBe('two-sum');
    expect(meta.interview).toEqual(hostSession.interview);
  });

  it('does not mutate the caller-owned session', () => {
    const session: SessionMeta = { ...hostSession };
    publicSessionMeta(session);
    expect(session.guestToken).toBe('super-secret-invite-token');
  });
});

describe('room envelope builders', () => {
  it('never broadcasts the guest token through buildSessionRoomState', () => {
    const env = buildSessionRoomState(hostSession);
    expect(env.session.guestToken).toBeUndefined();
    expect(JSON.stringify(env)).not.toContain('super-secret-invite-token');
  });

  it('never broadcasts the guest token through buildRoomEnvelope', () => {
    const env = buildRoomEnvelope(hostSession, { canvas: emptyCanvas });
    expect(env.session.guestToken).toBeUndefined();
    expect(JSON.stringify(env)).not.toContain('super-secret-invite-token');
  });

  it('never broadcasts the guest token through buildCanvasRoomState', () => {
    const env = buildCanvasRoomState(hostSession, emptyCanvas);
    expect(env.session.guestToken).toBeUndefined();
  });

  it('still round-trips the rest of the session for guests', () => {
    const meta = extractSessionMeta(buildSessionRoomState(hostSession));
    expect(meta.kind).toBe('interview');
    expect(meta.sessionId).toBe('sess-1');
  });
});
