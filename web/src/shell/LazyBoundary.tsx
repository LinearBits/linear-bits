import { Suspense, useEffect, useLayoutEffect, useReducer, useRef, type ReactNode } from 'react';
import { onChunkArrival } from './memoizedImport';

function Waiting({ mark, children }: { mark: (waiting: boolean) => void; children: ReactNode }) {
  useLayoutEffect(() => {
    mark(true);
    return () => mark(false);
  }, [mark]);
  return children;
}

/**
 * `Suspense` that shows its content as soon as the chunk is in. React holds a
 * committed fallback for 300ms, but only when the retry is all it has to render;
 * a state update here renders the same content without that hold.
 */
export function LazyBoundary({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const [, render] = useReducer((count: number) => count + 1, 0);
  const waiting = useRef(false);
  const mark = useRef((next: boolean) => {
    waiting.current = next;
  }).current;
  useEffect(
    () =>
      onChunkArrival(() => {
        if (waiting.current) render();
      }),
    [],
  );
  return <Suspense fallback={<Waiting mark={mark}>{fallback}</Waiting>}>{children}</Suspense>;
}
