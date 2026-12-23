import { lazy, Suspense, useMemo } from 'react';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { loadMemoryRoomKeyExplorer, type MemoryRoomKeySpec } from '@/lib/memory/memoryRoomHost';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export type { MemoryRoomKeySpec };

/**
 * Starts fetching the key while its dialog is open, so Expand finds the decoder
 * and its stylesheet in place instead of reflowing the dialog when they arrive.
 */
export function preloadMemoryRoomExpandedKey(runtime: AppRuntime = currentAppRuntime()): void {
  // A failed fetch is contained where the key renders.
  void loadMemoryRoomKeyExplorer(runtime).catch(() => undefined);
}

export function MemoryRoomExpandedKey({ spec }: { spec: MemoryRoomKeySpec }) {
  const runtime = useAppRuntime();
  const MemoryRoomExpandedKeyExplorer = useMemo(
    () => lazy(() => loadMemoryRoomKeyExplorer(runtime)),
    [runtime],
  );
  return (
    <ErrorBoundary
      label="memory-room-key"
      fallback={
        <p className="text-sm text-ink3" role="status">
          The decoder key could not load.{' '}
          <button
            tabIndex={0}
            type="button"
            className="text-accent underline"
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </p>
      }
    >
      <Suspense
        fallback={
          <p className="text-sm text-ink3" role="status">
            Loading the decoder key…
          </p>
        }
      >
        <MemoryRoomExpandedKeyExplorer spec={spec} />
      </Suspense>
    </ErrorBoundary>
  );
}
