import { type ReactNode, useMemo } from 'react';
import { RealtimeProfileContext } from '@linearbits/realtime';
import { useAuth } from '@/shell/auth';

/** Bridges main-app auth into the shared realtime profile context. */
export function RealtimeProfileBridge({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const value = useMemo(() => ({ userId }), [userId]);
  return (
    <RealtimeProfileContext.Provider value={value}>{children}</RealtimeProfileContext.Provider>
  );
}
