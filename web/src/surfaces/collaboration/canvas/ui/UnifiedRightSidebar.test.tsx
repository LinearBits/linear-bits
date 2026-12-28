/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { CanvasFrameContext, CanvasStaticContext } from '../CanvasContext';
import type { CanvasFrame, CanvasStatic } from '../CanvasContext';

const renders = vi.hoisted(() => ({ sidebar: 0 }));

vi.mock('@/store/workspace', () => {
  const chrome = {
    rightOpen: true,
    setRightOpen: () => undefined,
    rightTab: 'analysis',
    setRightTab: () => undefined,
    present: false,
    sidePanelTab: null,
    setSidePanelTab: () => undefined,
    setRightWide: () => undefined,
    isMobile: false,
  };
  const canvasHud = {};
  const navigation = {
    mode: 'visualize',
    setMode: () => undefined,
    enterCanvas: () => undefined,
    setProblemFocused: () => undefined,
  };
  const appearance = { tweaks: { controls: false }, theme: 'dark', density: 'normal' };
  return {
    useWorkspaceChrome: () => chrome,
    useWorkspaceCanvasHud: () => canvasHud,
    useWorkspaceNavigation: () => navigation,
    useWorkspaceAppearance: () => appearance,
  };
});

// Called once per sidebar render and nowhere else here: the render counter.
vi.mock('./NodePropertiesBody', () => ({
  NodePropertiesBody: () => null,
  useHasSelectedPanel: () => {
    renders.sidebar += 1;
    return false;
  },
}));
vi.mock('./canvasChromeBodies', () => ({
  CanvasActionsBody: () => null,
  CanvasPropsBody: () => null,
  PanelsBody: () => null,
}));
vi.mock('./TransportBarCore', () => ({ TransportBar: () => null }));
vi.mock('../widgets/registry', () => ({ widgetsForTab: () => [] }));
vi.mock('../widgets/WidgetSection', () => ({ WidgetSection: () => null }));
vi.mock('@/core/panelAccent', () => ({
  panelAccent: () => 'currentColor',
}));
vi.mock('@/components/shared/nodeui/panelIcons', () => ({
  nodeIcon: () => null,
}));
vi.mock('@/surfaces/collaboration/collab', () => ({ useCanvasCollabOptional: () => null }));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => null,
  useCanvasPresenceOptional: () => null,
}));
vi.mock('./RightSidebarLayersTab', () => ({ RightSidebarLayersTab: () => null }));
vi.mock('./RightSidebarLiveTab', () => ({ RightSidebarLiveTab: () => null }));
vi.mock('./RightSidebarShortcutsTab', () => ({ RightSidebarShortcutsTab: () => null }));
vi.mock('./RightSidebarViewControls', () => ({ RightSidebarViewControls: () => null }));

import { UnifiedRightSidebar } from './UnifiedRightSidebar';

const canvasStatic = { plugin: { tabs: [] } } as unknown as CanvasStatic;
const frameAt = (index: number) =>
  ({ frames: [{}, {}, {}, {}], player: { index } }) as unknown as CanvasFrame;

function Harness({ frame, children }: { frame: CanvasFrame; children: ReactNode }) {
  return (
    <CanvasStaticContext.Provider value={canvasStatic}>
      <CanvasFrameContext.Provider value={frame}>{children}</CanvasFrameContext.Provider>
    </CanvasStaticContext.Provider>
  );
}

describe('UnifiedRightSidebar', () => {
  it('advances the step chip on a player tick without re-rendering the sidebar', () => {
    const sidebar = <UnifiedRightSidebar />;
    const { rerender } = render(<Harness frame={frameAt(0)}>{sidebar}</Harness>);
    expect(screen.getByText('1 / 4')).toBeTruthy();
    const sidebarRenders = renders.sidebar;

    rerender(<Harness frame={frameAt(2)}>{sidebar}</Harness>);
    expect(screen.getByText('3 / 4')).toBeTruthy();
    expect(renders.sidebar).toBe(sidebarRenders);
    expect(screen.queryByRole('tab', { name: /Collab/i })).toBeNull();
  });
});
