import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useScratchAccountSyncReady, useScratchScopeReady } from '../useScratchAccountSync';
import { ScratchWorkspace } from '../workspace/ScratchWorkspace';
import { leaveQuickScratch } from './leaveQuickScratch';

/**
 * The drawer's working area: the same scratch workspace the Scratch page
 * mounts. Split from the drawer so this chunk — which carries the editors — is
 * fetched on the first open rather than with every page the drawer is mounted
 * on. Anything that leaves for another page closes the drawer first, so it
 * never covers the page the learner asked for, and takes the drawer's history
 * entry so Back does not land on a copy of the page underneath.
 */
export function QuickScratchDrawerBody() {
  const scope = useScratchScopeReady();
  if (!scope) return null;
  return <QuickScratchDrawerBodyInner key={scope} />;
}

function QuickScratchDrawerBodyInner() {
  const runtime = useAppRuntime();
  const { openProblem, enterBrowse, enterMemoryRooms } = useWorkspaceNavigation();
  const accountSyncReady = useScratchAccountSyncReady();
  return (
    <ScratchWorkspace
      variant="dialog"
      accountSyncReady={accountSyncReady}
      onOpenProblem={(itemId) => {
        const replace = leaveQuickScratch(runtime);
        openProblem(itemId, replace ? { replace } : undefined);
      }}
      onOpenRoom={(itemId) => {
        const replace = leaveQuickScratch(runtime);
        enterMemoryRooms(itemId, replace ? { replace } : undefined);
      }}
      onBrowse={() => {
        const replace = leaveQuickScratch(runtime);
        enterBrowse(null, null, replace ? { replace } : undefined);
      }}
    />
  );
}
