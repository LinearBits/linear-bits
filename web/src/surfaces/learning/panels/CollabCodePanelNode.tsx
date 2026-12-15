import {
  CollabCodeStudioBody,
  CollabCodeStudioToolbar,
} from '@/surfaces/learning/learn/studio/CollabCodeStudio';
import { SubDocSyncProvider } from '@/surfaces/collaboration/collab/sync/SubDocSyncProvider';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import { PanelNodeHeader } from './PanelNodeHeader';

export function CollabCodePanelNode({ headerProps }: Pick<PanelNodeBodyProps, 'headerProps'>) {
  return (
    <SubDocSyncProvider kind="collab-code">
      <PanelNodeHeader
        {...headerProps}
        inlineToolbar={
          <div className="panel-inline-toolbar panel-inline-toolbar--collab-code nodrag flex min-w-0 flex-1 flex-nowrap items-center gap-0.5 overflow-hidden">
            <CollabCodeStudioToolbar />
          </div>
        }
      />
      <CollabCodeStudioBody />
    </SubDocSyncProvider>
  );
}
