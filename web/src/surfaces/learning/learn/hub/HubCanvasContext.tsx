import { createContext, useContext, type ReactNode } from 'react';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content/types';

export interface HubCanvasBodyProps {
  plugin: ProblemPlugin<any, any> | null | undefined;
  item: Item;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  player: Player;
  frame: Frame<any> | undefined;
  pluginLoading: boolean;
  runtimeError: string | null;
  problemFocused: boolean;
  backToBrowse: () => void;
}

const HubCanvasBodyContext = createContext<HubCanvasBodyProps | null>(null);

export function HubCanvasBodyProvider({
  value,
  children,
}: {
  value: HubCanvasBodyProps;
  children: ReactNode;
}) {
  return <HubCanvasBodyContext.Provider value={value}>{children}</HubCanvasBodyContext.Provider>;
}

export function useHubCanvasBody(): HubCanvasBodyProps {
  const ctx = useContext(HubCanvasBodyContext);
  if (!ctx) throw new Error('useHubCanvasBody must be used within HubCanvasBodyProvider');
  return ctx;
}
