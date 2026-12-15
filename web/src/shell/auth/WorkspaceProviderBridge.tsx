import type { ReactNode } from 'react';
import { WorkspaceProvider } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';

/** Shell-layer bridge: wires auth profile into the store workspace provider. */
export function WorkspaceProviderBridge({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  return <WorkspaceProvider profile={profile}>{children}</WorkspaceProvider>;
}
