import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePlayer } from '@/core/usePlayer';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Frame, ProblemPlugin } from '@/core/types';
import { EMPTY_BOOT_CATALOG, useLiveCatalog } from '@/content/catalogStore';
import type { Catalog } from '@/content/catalog';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import type { Item } from '@/content/types';
import { clearPluginFrameCache, recordPluginFrames } from '@/lib/canvas/pluginRecordCache';
import { prefetchContentProblemBrief } from '@/platform/api/contentBodyCache';
import { useAuthOptional } from '@/platform/session/authContext';
import { useWorkspacePlugin } from '@/hooks/useWorkspacePlugin';
import { useWorkspaceUrlState } from '@/hooks/useWorkspaceUrlState';

export interface WorkspaceFrameResult {
  frames: Frame<any>[];
  runtimeError: string | null;
}

interface WorkspaceRuntimeVariantResolution {
  item: Item;
  activeItemId: string;
  animationId: string;
  pluginId: string | undefined;
}

async function resolveWorkspaceRuntimeVariantPluginId(
  item: Item,
  activeItemId: string,
  animationId: string,
): Promise<string | undefined> {
  try {
    const { resolveWorkspaceRuntimePluginId } = await import('@/hooks/workspaceRuntimePluginId');
    return resolveWorkspaceRuntimePluginId(item, activeItemId, animationId);
  } catch {
    return item.id === activeItemId ? item.pluginId?.trim() : undefined;
  }
}

export function resolveWorkspaceRuntimeItem(
  activeItemId: string,
  problemFocused = true,
  liveCatalog: Catalog = EMPTY_BOOT_CATALOG,
): Item | undefined {
  if (!problemFocused) return liveCatalog.items[0];
  return activeItemId ? liveCatalog.getItem(activeItemId) : liveCatalog.items[0];
}

export function recordWorkspaceFrames(
  plugin: ProblemPlugin<any, any> | null | undefined,
  input: unknown,
  runtime?: import('@/lib/runtime/appRuntimeTypes').AppRuntime,
): WorkspaceFrameResult {
  if (!plugin) return { frames: [], runtimeError: null };
  if (input == null && !plugin.meta.static) return { frames: [], runtimeError: null };

  try {
    // recordBoundedFrames throws a TypeError naming the plugin for non-array output.
    const frames = recordPluginFrames(plugin, input, runtime);
    if (frames.length === 0)
      return { frames: [], runtimeError: 'The preview did not return any frames.' };
    return { frames, runtimeError: null };
  } catch (error) {
    const detail =
      error instanceof Error && error.message
        ? error.message
        : 'The preview could not be rendered.';
    return { frames: [], runtimeError: detail };
  }
}

const EMPTY_FRAMES: Frame<any>[] = [];

export function useWorkspaceRuntime(activeItemId: string, animationId?: string, enabled = true) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const liveCatalog = useLiveCatalog();
  const item = resolveWorkspaceRuntimeItem(activeItemId, enabled, liveCatalog);
  const recordingActive = enabled && item?.kind === 'problem';
  const defaultPluginId = item?.id === activeItemId ? item.pluginId?.trim() : undefined;
  const requestedAnimationId = animationId?.trim();
  const needsVariantLookup = Boolean(
    item &&
    defaultPluginId &&
    requestedAnimationId &&
    requestedAnimationId.toLowerCase() !== defaultPluginId.toLowerCase(),
  );

  useEffect(() => {
    if (!authReady || !enabled || item?.kind !== 'problem') return;
    const contentId = problemContentIdForItem(item);
    if (contentId) prefetchContentProblemBrief(contentId, item.id);
  }, [authReady, enabled, item]);

  const variantQuery = useQuery<WorkspaceRuntimeVariantResolution>(
    {
      queryKey: ['workspace-runtime-variant', item?.id ?? null, activeItemId, requestedAnimationId],
      queryFn: async () => {
        const pluginId = await resolveWorkspaceRuntimeVariantPluginId(
          item!,
          activeItemId,
          requestedAnimationId!,
        );
        return {
          item: item!,
          activeItemId,
          animationId: requestedAnimationId!,
          pluginId,
        };
      },
      enabled: Boolean(needsVariantLookup && item && requestedAnimationId),
      staleTime: Infinity,
    },
    runtime.queryClient,
  );
  const variantResolution = variantQuery.data;

  const activeVariantResolution =
    needsVariantLookup &&
    item &&
    requestedAnimationId &&
    variantResolution?.item === item &&
    variantResolution.activeItemId === activeItemId &&
    variantResolution.animationId === requestedAnimationId
      ? variantResolution
      : undefined;
  const runtimePluginId = !item
    ? undefined
    : needsVariantLookup
      ? activeVariantResolution?.pluginId
      : defaultPluginId;
  const variantPending = needsVariantLookup && !activeVariantResolution;
  const { plugin, pluginLoading, pluginError } = useWorkspacePlugin(
    runtimePluginId,
    enabled && !!item && !variantPending,
  );
  // Persist the variant in the share URL only when it's a real, non-default pick
  // (the default animation shares the problem's own id and needs no URL entry).
  // While the lookup is pending, keep the requested pick: dropping it here let
  // the URL sync strip `animation=` before the variant could load, and a deep
  // link then reopened on the default animation.
  const persistAnimationId = variantPending
    ? requestedAnimationId
    : item && animationId && runtimePluginId === animationId && animationId !== item.pluginId
      ? animationId
      : undefined;
  const { inputId, customInput, setCustomInput, selectInput } = useWorkspaceUrlState(
    plugin,
    activeItemId,
    persistAnimationId,
  );

  const input = plugin?.inputs.find((candidate) => candidate.id === inputId) ?? plugin?.inputs[0];
  const effectiveValue = customInput ?? input?.value;
  // Record after paint. `plugin.record` walks the whole animation, and doing
  // that in render held the two-column problem page behind "Loading animation…".
  const [recorded, setRecorded] = useState<{
    plugin: ProblemPlugin<any, any> | null | undefined;
    input: unknown;
    frames: Frame<any>[];
    runtimeError: string | null;
  } | null>(null);
  useEffect(() => {
    if (!recordingActive) {
      clearPluginFrameCache(runtime);
      return;
    }
    return () => clearPluginFrameCache(runtime);
  }, [recordingActive, runtime]);

  useEffect(() => {
    if (!recordingActive || !plugin) {
      setRecorded(null);
      return;
    }
    const pluginAtStart = plugin;
    const inputAtStart = effectiveValue;
    // Yield so the two-column page paints before a long recorder pass.
    const timer = window.setTimeout(() => {
      const result = recordWorkspaceFrames(pluginAtStart, inputAtStart, runtime);
      setRecorded({
        plugin: pluginAtStart,
        input: inputAtStart,
        frames: result.frames,
        runtimeError: result.runtimeError,
      });
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [recordingActive, plugin, effectiveValue, runtime]);
  const recordingSettled =
    recordingActive &&
    recorded != null &&
    recorded.plugin === plugin &&
    Object.is(recorded.input, effectiveValue);
  // Keep the previous sample's frames while the next sample records so a
  // sample switch does not tear the page down. A new plugin starts empty.
  const frames =
    recordingActive && recorded != null && recorded.plugin === plugin
      ? recorded.frames
      : EMPTY_FRAMES;
  const frameError = recordingSettled ? recorded.runtimeError : null;
  // Prefer an explicit load failure over a frame-recording error so the empty
  // canvas explains a missing chunk instead of a blank "no frames" state.
  const runtimeError = pluginError ?? frameError;
  // A new frame list restarts the timeline. Two animation variants — or two
  // sample inputs — can share a frame count, which a frame-total watch alone misses,
  // leaving the scrubber parked on a step from the previous run.
  const player = usePlayer(Math.max(frames.length, 1), frames);
  const frame = frames[player.index] ?? frames[0];

  return {
    item,
    plugin,
    pluginLoading: pluginLoading || variantPending,
    pluginError,
    inputId,
    customInput,
    setCustomInput,
    selectInput,
    frames,
    runtimeError,
    player,
    frame,
  };
}
