import { createContext, useContext, type ReactNode } from 'react';
import * as Y from 'yjs';
import type { CanvasDoc } from '../protocol/collabProtocol';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';
import type { CanvasGraph } from './yjsCanvasBinding';
import type { YjsCollabMode, YjsCollabStatus } from './yjsConfig';

export interface YjsCollabApi {
  doc: Y.Doc | null;
  mode: YjsCollabMode;
  status: YjsCollabStatus;
  /**
   * `doc` has merged the server's copy of the room at least once. Every write
   * into `doc` waits for it: a map created before then replaces the one the
   * server holds under the same key instead of merging with it.
   */
  synced: boolean;
  /** This device synced the room before: boards wait for it instead of staging locally. */
  rejoin?: boolean;
  /** Disconnected because the interview host has not admitted this guest yet. */
  admissionPending?: boolean;
  /** Disconnected because the host has the board locked; reconnects on unlock. */
  lockPending?: boolean;
  /** The host removed this guest from the interview; nothing reconnects it. */
  kicked?: boolean;
  /** The session has ended; the board shows its saved state and nothing reconnects. */
  ended?: boolean;
  persistenceError?: string | null;
  retry: () => void;
  /** Shadow mode: replace Yjs state from host snapshots. */
  mirrorSnapshots: (canvas: CanvasDoc, subDocs?: Record<string, SubDocSnapshot>) => void;
  /** Transport mode: incremental graph write. */
  writeGraph: (graph: CanvasGraph) => void;
}

const defaultApi: YjsCollabApi = {
  doc: null,
  mode: 'off',
  status: 'idle',
  synced: false,
  persistenceError: null,
  retry: () => {},
  mirrorSnapshots: () => {},
  writeGraph: () => {},
};

const YjsCollabContext = createContext<YjsCollabApi>(defaultApi);

export function YjsCollabProvider({
  value,
  children,
}: {
  value: YjsCollabApi;
  children: ReactNode;
}) {
  return <YjsCollabContext.Provider value={value}>{children}</YjsCollabContext.Provider>;
}

export function useYjsCollab(): YjsCollabApi {
  return useContext(YjsCollabContext);
}
