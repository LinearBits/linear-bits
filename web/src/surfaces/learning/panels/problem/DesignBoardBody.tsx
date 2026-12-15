import { useMemo, useState } from 'react';
import { PanelBody as PanelBodyShell } from '@/components/shared/nodeui';
import type { HeaderDensity, PanelNodeHeaderProps } from '@/core/panelNodeBodyTypes';
import { patternsForTags } from '@/content/patterns';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { CompactSegmentedTabs } from '@/shell/CompactSegmentedTabs';
import { PanelNodeHeader } from '../PanelNodeHeader';
import { PatternLessonPanelBody } from './PatternLessonPanelBody';
import { AlgorithmStepsCanvas } from './AlgorithmStepsCanvas';
import { designBoardTabs, type DesignBoardTab, type DesignBoardTabId } from './designBoardTabs';

/**
 * Design board node — the studio's right-hand surface. One panel, tabbed:
 * Readable Steps for design problems, plus Pattern when the problem's leading
 * card ships a playbook.
 */
export function DesignBoardCanvasBody({
  headerProps,
  hideHeader,
  headerDensity,
  narrowBody,
}: {
  headerProps: PanelNodeHeaderProps;
  hideHeader: boolean;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
}) {
  const { item } = useCanvasStatic();
  const tabs = useMemo(() => designBoardTabs(item), [item]);
  const defaultTabId = tabs[0]?.id ?? 'steps';
  const [selection, setSelection] = useState<{
    readonly itemId: string;
    readonly tabId: DesignBoardTabId;
  }>(() => ({ itemId: item.id, tabId: defaultTabId }));
  const activeId = selection.itemId === item.id ? selection.tabId : defaultTabId;
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const primaryPatternId = useMemo(() => patternsForTags(item.tags)[0]?.id ?? null, [item.tags]);
  const [patternLessonId, setPatternLessonId] = useState<{
    readonly itemId: string;
    readonly id: string;
  } | null>(null);
  const activePatternId =
    patternLessonId?.itemId === item.id ? patternLessonId.id : primaryPatternId;

  // No Steps / Pattern content — omit the empty board entirely.
  if (!active) return null;

  const tabsEl = (
    <div className="design-board-tabs nodrag flex min-w-0 flex-1 items-end overflow-visible pe-1">
      <CompactSegmentedTabs
        tabs={tabs}
        activeKey={active.id}
        keyFor={(tab: DesignBoardTab) => tab.id}
        onSelect={(tab: DesignBoardTab) => setSelection({ itemId: item.id, tabId: tab.id })}
        controlsFor={(tab: DesignBoardTab) =>
          tab.id === active.id ? tabPanelId(headerProps.id, tab.id) : undefined
        }
        ariaLabel="Design board views"
        className="panel-inline-toolbar panel-inline-toolbar--design-board flex min-w-0 flex-1 items-end"
        tabClassName="design-board-tab !items-center !border-r-0 last:!border-r-0"
        selectedClassName="design-board-tab--active"
        idleClassName="design-board-tab--idle"
      />
    </div>
  );

  const panel = (
    <div
      id={tabPanelId(headerProps.id, active.id)}
      role="tabpanel"
      aria-label={active.label}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {active.id === 'steps' ? (
        <AlgorithmStepsCanvas />
      ) : (
        <PatternLessonPanelBody
          patternId={activePatternId}
          embedded
          onPatternChange={(next) => {
            setPatternLessonId({ itemId: item.id, id: next });
            setSelection({ itemId: item.id, tabId: 'pattern' });
          }}
        />
      )}
    </div>
  );

  return (
    <div className="group/viz relative flex min-h-0 flex-1 flex-col">
      {!hideHeader ? (
        <PanelNodeHeader {...headerProps} hideIdentity inlineToolbar={tabsEl} />
      ) : null}
      <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
        {panel}
      </PanelBodyShell>
    </div>
  );
}

function tabPanelId(nodeId: string, tabId: DesignBoardTabId): string {
  return `design-board-${nodeId}-${tabId}`;
}
