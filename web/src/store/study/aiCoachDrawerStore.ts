import { create } from 'zustand';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import type { AiCoachContextKind } from '@/platform/api/aiCoachChatApi';

export interface AiCoachDrawerContext {
  contextKind: AiCoachContextKind;
  contextItemId?: string;
  contextMeta?: Record<string, unknown>;
  label?: string;
}

interface AiCoachDrawerState {
  open: boolean;
  everOpened: boolean;
  activeContext: AiCoachDrawerContext | null;
  draftPrompt: string | null;
  draftNonce: number;
  freshNonce: number;
}

const initialState: AiCoachDrawerState = {
  open: false,
  everOpened: false,
  activeContext: null,
  draftPrompt: null,
  draftNonce: 0,
  freshNonce: 0,
};

const useAiCoachDrawerStore = create<AiCoachDrawerState>(() => initialState);

onAccountStateCleared(() => {
  useAiCoachDrawerStore.setState({
    ...initialState,
    everOpened: useAiCoachDrawerStore.getState().everOpened,
  });
});

export function openAiCoachDrawer(options?: {
  context?: AiCoachDrawerContext;
  prompt?: string;
  freshThread?: boolean;
}): void {
  const prev = useAiCoachDrawerStore.getState();
  useAiCoachDrawerStore.setState({
    open: true,
    everOpened: true,
    activeContext: options?.context ?? prev.activeContext,
    draftPrompt: options?.prompt ?? null,
    draftNonce: options?.prompt ? prev.draftNonce + 1 : prev.draftNonce,
    freshNonce: options?.freshThread ? prev.freshNonce + 1 : prev.freshNonce,
  });
}

export function closeAiCoachDrawer(): void {
  if (!useAiCoachDrawerStore.getState().open) return;
  useAiCoachDrawerStore.setState({ open: false });
}

export function toggleAiCoachDrawer(context?: AiCoachDrawerContext): void {
  if (useAiCoachDrawerStore.getState().open) {
    closeAiCoachDrawer();
    return;
  }
  openAiCoachDrawer(context ? { context } : undefined);
}

export function publishAiCoachContext(context: AiCoachDrawerContext | null): void {
  useAiCoachDrawerStore.setState({ activeContext: context });
}

export function consumeAiCoachDraftPrompt(): void {
  if (useAiCoachDrawerStore.getState().draftPrompt === null) return;
  useAiCoachDrawerStore.setState({ draftPrompt: null });
}

export function useAiCoachDrawerState(): AiCoachDrawerState {
  return useAiCoachDrawerStore();
}
