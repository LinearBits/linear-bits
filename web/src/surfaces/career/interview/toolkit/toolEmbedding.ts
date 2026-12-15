import { createContext, useContext } from 'react';

/**
 * A tool shown inside a host that already names it, says solo or live and
 * offers pinning (the board rail's panel): the tool drops its own title block,
 * room strip and pin button and keeps only its actions.
 */
export const ToolEmbeddedContext = createContext(false);

export function useToolEmbedded(): boolean {
  return useContext(ToolEmbeddedContext);
}

/**
 * The tool is on screen. The Tools view keeps its tool mounted while the board
 * shows (`display: none`), so live clocks stop ticking there until it is back.
 */
export const ToolVisibleContext = createContext(true);

export function useToolVisible(): boolean {
  return useContext(ToolVisibleContext);
}
