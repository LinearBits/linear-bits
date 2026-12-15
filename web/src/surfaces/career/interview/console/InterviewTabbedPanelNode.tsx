import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { PanelBody as PanelBodyShell } from '@/components/shared/nodeui';
import type {
  HeaderDensity,
  PanelNodeBodyProps,
  PanelNodeHeaderProps,
} from '@/core/panelNodeBodyTypes';
import { CompactSegmentedTabs } from '@/shell/CompactSegmentedTabs';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { STUDIO_CHANNEL_META } from '@/shell/studioChrome';
import { useStudioSessionData } from '@/surfaces/career/interview/console/StudioSessionProvider';
import {
  INTERVIEW_GROUP_TABS,
  resolveInterviewTabMeta,
  useInterviewTabMetaContext,
} from '@/surfaces/career/interview/console/interviewNodeTabs';
import { PrepLaunchBody } from '@/surfaces/career/interview/console/panels/prep';
import { useWorkspaceNavigation } from '@/store/workspace';

export function InterviewTabbedPanelNode({
  channelKind,
  headerProps,
  headerDensity,
  narrowBody,
  renderHeader,
  renderBody,
}: Pick<PanelNodeBodyProps, 'headerProps' | 'narrowBody'> & {
  headerDensity: HeaderDensity;
  channelKind: string;
  renderHeader: (headerProps: PanelNodeHeaderProps, inlineToolbar?: ReactNode) => ReactNode;
  renderBody: (kind: string) => ReactNode;
}) {
  const tabs = INTERVIEW_GROUP_TABS[channelKind];
  const collab = useCanvasCollabOptional();
  const { canvasVariant } = useWorkspaceNavigation();
  const { questions } = useStudioSessionData();
  const metaContext = useInterviewTabMetaContext({
    ...(collab ? { isCollaborating: collab.isCollaborating, isHost: collab.isHost } : {}),
    questionCount: questions.length,
  });
  const [activeKind, setActiveKind] = useState(tabs?.[0]?.kind ?? '');
  const idBase = useId();
  const active = tabs?.find((tab) => tab.kind === activeKind) ?? tabs?.[0];
  if (!tabs || !active) return <>{renderHeader(headerProps)}</>;
  const meta = (STUDIO_CHANNEL_META[channelKind] ?? 'Session').toUpperCase();
  // The active kind is part of the id: only the selected tab gets aria-controls
  // (inactive panels are never rendered), so the target must move with it.
  const panelId = `${idBase}-${active.kind}`;

  // Pre-live on the Interview Studio, the Session channel IS the launch
  // console: readiness detail + Start. One green track carries prep → live.
  const liveInterview = !!collab && collab.isCollaborating && collab.session.kind === 'interview';
  if (channelKind === 'interview-session' && !liveInterview && canvasVariant === 'interview') {
    return (
      <>
        {renderHeader(
          headerProps,
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <StudioMetaLabel className="panel-node-header__channel-label hidden shrink-0 sm:inline">
              LAUNCH
            </StudioMetaLabel>
          </div>,
        )}
        <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
          <PrepLaunchBody />
        </PanelBodyShell>
      </>
    );
  }

  return (
    <>
      {renderHeader(
        headerProps,
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <StudioMetaLabel className="panel-node-header__channel-label hidden shrink-0 sm:inline">
            {meta}
          </StudioMetaLabel>
          <CompactSegmentedTabs
            tabs={tabs}
            activeKey={active.kind}
            keyFor={(tab) => tab.kind}
            onSelect={(tab) => setActiveKind(tab.kind)}
            controlsFor={(tab) => (tab.kind === active.kind ? panelId : undefined)}
            metaFor={(tab) => resolveInterviewTabMeta(tab, metaContext)}
            ariaLabel="Interview tools"
            showInfo
            className="panel-inline-toolbar panel-inline-toolbar--interview-tabs nodrag flex min-w-0 flex-1 items-stretch overflow-hidden border border-y-0 border-edge bg-panel/20"
            selectedClassName="interview-segmented-tabs__tab--channel bg-[color-mix(in_srgb,var(--panel-accent,var(--accent))_14%,transparent)] text-ink"
          />
        </div>,
      )}
      <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
        <div
          id={panelId}
          role="tabpanel"
          aria-label={active.label}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {renderBody(active.kind)}
        </div>
      </PanelBodyShell>
    </>
  );
}
