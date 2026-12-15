import { AssembleModes } from '@/surfaces/learning/learn/studio/components/AssembleModes';
import { StudioContentPanel } from './studioSplitLayout';

/** Assemble hero — multi-type piece games (Snap Call, Blocks, Parsons, …). Problem is its own canvas node. */
export function StudioAssembleStageBody() {
  return (
    <StudioContentPanel className="studio-content-panel--assemble">
      <div className="studio-assemble-stage-body flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        <AssembleModes />
      </div>
    </StudioContentPanel>
  );
}
