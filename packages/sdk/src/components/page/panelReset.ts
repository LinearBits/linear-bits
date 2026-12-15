import { createContext } from 'react';

/**
 * The screen's identity (workspace, company, path) from the route boundary:
 * every `PanelBoundary` below clears its failure when it changes, so moving to
 * another record or company retries a crashed panel the way the route does.
 */
export const PanelResetContext = createContext<string | undefined>(undefined);
