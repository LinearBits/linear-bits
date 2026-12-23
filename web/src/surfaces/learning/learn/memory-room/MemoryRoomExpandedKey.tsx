import { lazy, Suspense } from 'react';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { loadMemoryRoomKeyExplorer, type MemoryRoomKeySpec } from '@/lib/memory/memoryRoomHost';

export type { MemoryRoomKeySpec };

// Its own chunk, registered by routing (`@/lib/memory/memoryRoomHost`): the
// explorer renders the room decoder, which dialog hosts (mind maps) must not import.
const loadExplorer = () => loadMemoryRoomKeyExplorer();

const MemoryRoomExpandedKeyExplorer = lazy(loadExplorer);

/**
 * Starts fetching the key while its dialog is open, so Expand finds the decoder
 * and its stylesheet in place instead of reflowing the dialog when they arrive.
 */
export function preloadMemoryRoomExpandedKey(): void {
  // A failed fetch is contained where the key renders.
  void loadExplorer().catch(() => undefined);
}

export function MemoryRoomExpandedKey({ spec }: { spec: MemoryRoomKeySpec }) {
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
