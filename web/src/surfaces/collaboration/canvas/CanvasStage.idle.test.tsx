/**
 * @vitest-environment happy-dom
 *
 * An idle canvas must stop rendering. Two effect loops kept the standalone
 * canvas busy forever: `usePlayer`'s per-render object republished the canvas
 * project API into the workspace chrome context (~120 chrome re-renders a
 * second here), and a fresh default `baseFrames` array re-armed the workflow
 * runner, whose rebuild re-rendered the canvas through the replay store.
 *
 * Mounted on a bare root rather than through act(): act() keeps flushing until
 * the tree settles, so a loop would hang the run instead of failing it.
 */
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

const AUTH = vi.hoisted(() => ({
  configured: false,
  loading: false,
  authUnavailable: false,
  identityEpoch: 0,
  userId: null,
  profile: null,
  isAnonymous: true,
  impersonating: false,
  impersonatorEmail: null,
  ensureSignedIn: async () => null,
  ensureSignedInAccount: async () => null,
  providers: {},
  providersLoading: false,
  providersError: false,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => AUTH,
  useAuthOptional: () => AUTH,
}));

import { WorkspaceProvider, useWorkspaceChrome } from '@/store/workspace';
import { ReplayStoreProvider, useReplayStore } from '@/store/replay';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { ToastProvider } from '@/shell/ToastProvider';
import { CanvasStage } from './CanvasStage';

const renders = { chrome: 0, replay: 0 };

function ChromeConsumer() {
  useWorkspaceChrome();
  renders.chrome += 1;
  return null;
}

function ReplayConsumer() {
  useReplayStore();
  renders.replay += 1;
  return null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined };
const previousActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;

afterEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
});

it('stops re-rendering the workspace once a standalone canvas is idle', async () => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    root.render(
      <ToastProvider>
        <WorkspaceProvider>
          <ReplayStoreProvider>
            <AppHeaderProvider>
              <ChromeConsumer />
              <ReplayConsumer />
              <CanvasStage standalone />
            </AppHeaderProvider>
          </ReplayStoreProvider>
        </WorkspaceProvider>
      </ToastProvider>,
    );
    // Mount, the first publish, and the runner's 150ms debounce all land here.
    await sleep(600);
    const settled = { ...renders };
    await sleep(600);
    expect(renders).toEqual(settled);
  } finally {
    root.unmount();
    host.remove();
  }
});
