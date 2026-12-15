import type { ComponentType, ReactNode } from 'react';
import type { PanelNodeData } from '@/lib/canvas/panelFlowTypes';

export type InterviewPanelBodiesLoader = () => Promise<Record<string, ComponentType>>;

let interviewPanelBodiesLoader: InterviewPanelBodiesLoader | null = null;

/** Called once by the shell to supply interview panel bodies without creating a panels -> interview import. */
export function registerInterviewPanelBodiesLoader(loader: InterviewPanelBodiesLoader): void {
  interviewPanelBodiesLoader = loader;
}

export async function loadInterviewPanelBodies(): Promise<Record<string, ComponentType>> {
  return interviewPanelBodiesLoader ? interviewPanelBodiesLoader() : {};
}

export type HeaderDensity = 'compact' | 'spacious' | 'ultra';

export type PanelNodeHeaderProps = {
  id: string;
  data: PanelNodeData;
  accent: string;
  selected: boolean;
  collapsed: boolean;
  density: HeaderDensity;
  mode: string;
  showBigO: boolean;
  onToggleBigO: () => void;
  showSideToggle: boolean;
  sideOpen: boolean;
  sideLabel: string;
  onToggleSide: () => void;
  inlineToolbar?: ReactNode;
  /** Content rendered beside the title inside the identity cluster (e.g. Practice drill chrome). */
  titleAccessory?: ReactNode;
  /** Drop icon+title identity so `inlineToolbar` (tabs) owns the leading slot. */
  hideIdentity?: boolean;
  headerClassName?: string;
};

export type PanelNodeBodyProps = {
  id: string;
  data: PanelNodeData;
  headerProps: PanelNodeHeaderProps;
  headerDensity: HeaderDensity;
  flushBody: boolean;
  vizCanvas: boolean;
  boardCanvas: boolean;
  narrowBody: boolean;
  bodyCap?: number;
  showBigO: boolean;
  onBigOOpenChange: (open: boolean) => void;
  collapsed: boolean;
  /** When true, render the 3×3 layout frame instead of normal panel content. */
  layoutHostMode?: boolean;
};
