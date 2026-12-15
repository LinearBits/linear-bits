import { hasOwn } from '@/lib/runtime/hasOwn';
import { resolvePanelKind } from './panelAliases';
import { PANEL_EXTENSION_CHROME } from './panelExtensions';

export type PanelNodeChrome = {
  hideTargetHandle?: boolean;
  hideSourceHandle?: boolean;
  /** Tailwind classes applied to the panel root when expanded */
  panelMinClass?: string;
  /** Tailwind classes applied to the body wrapper when expanded */
  bodyMinClass?: string;
  /** Treat as code-studio-like for flex/min-h-0 body layout on the panel root */
  codeLike?: boolean;
  /** Expanded body uses min-h-0 flex-1 overflow-hidden (workbench, code panels) */
  bodyFlex?: boolean;
  /**
   * Body height follows content (for useFitContentSize). Skips flex-1 /
   * overflow-hidden body clipping that would trap scrollHeight at the node estH.
   */
  contentSized?: boolean;
};

export const PANEL_NODE_CHROME: Partial<Record<string, PanelNodeChrome>> = {
  problem: { hideTargetHandle: true, hideSourceHandle: true },
  'block-sim': { hideTargetHandle: true, hideSourceHandle: true, contentSized: true },
  viz: { hideTargetHandle: true, hideSourceHandle: true },
  jigsaw: {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[420px]',
    bodyFlex: true,
  },
  'design-mermaid': {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[380px]',
    bodyFlex: true,
  },
  // Tabbed studio board (animation / blueprints / concept). Handles stay hidden
  // outside the studio; the studio itself opts into jigsaw ports via node data.
  'design-board': {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[420px]',
    bodyFlex: true,
  },
  'static-illustration': {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[320px]',
    bodyFlex: true,
  },
  workbench: {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[480px]',
    bodyFlex: true,
  },
  'pattern-lesson': {
    hideTargetHandle: true,
    hideSourceHandle: true,
    panelMinClass: 'min-h-[520px]',
    bodyFlex: true,
    contentSized: true,
  },
  'collab-code': { panelMinClass: 'min-h-[360px]', bodyFlex: true },
  whiteboard: { panelMinClass: 'min-h-[360px]', bodyFlex: true },
  'problem-card': { panelMinClass: 'min-h-[440px]', bodyFlex: true },
  'scene-card': { panelMinClass: 'min-h-[420px]', bodyFlex: true },
  'animation-card': { panelMinClass: 'min-h-[440px]', bodyFlex: true },
  'interview-session': { panelMinClass: 'min-h-[280px]' },
  'interview-evaluation': { panelMinClass: 'min-h-[300px]' },
  'interview-room': { panelMinClass: 'min-h-[180px]' },
  'interview-timeline': { panelMinClass: 'min-h-[180px]' },
  'interview-scorecard': { panelMinClass: 'min-h-[220px]' },
  'interview-export': { panelMinClass: 'min-h-[150px]' },
  'interview-recap': { panelMinClass: 'min-h-[170px]' },
  code: { codeLike: true },
  scratch: { codeLike: true },
  // Learning Studio composite surfaces (learn-only) need a real height on the
  // auto-sizing canvas so their split-layout (statement + board/games) fills.
  overview: {
    panelMinClass: 'min-h-[520px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  quiz: {
    panelMinClass: 'min-h-[440px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  build: {
    codeLike: true,
    panelMinClass: 'min-h-[460px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  run: {
    codeLike: true,
    contentSized: true,
    panelMinClass: 'min-h-[460px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  practice: {
    codeLike: true,
    panelMinClass: 'min-h-[460px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  // Learning-spine practice stages: full studio stages (not rail panels), so they
  // get a real min height on the auto-sizing canvas. Handles stay visible — unlike
  // the composite surfaces above, learn mode still wires mastery → code.
  reflect: { panelMinClass: 'min-h-[420px]' },
  'article-card': {
    panelMinClass: 'min-h-[460px]',
    bodyFlex: true,
    hideTargetHandle: true,
    hideSourceHandle: true,
  },
  ...PANEL_EXTENSION_CHROME,
};

const EMPTY: PanelNodeChrome = {};

function ownChrome(kind: string): PanelNodeChrome | undefined {
  return hasOwn(PANEL_NODE_CHROME, kind) ? PANEL_NODE_CHROME[kind] : undefined;
}

export function panelNodeChrome(kind: string): PanelNodeChrome {
  return ownChrome(kind) ?? ownChrome(resolvePanelKind(kind)) ?? EMPTY;
}
