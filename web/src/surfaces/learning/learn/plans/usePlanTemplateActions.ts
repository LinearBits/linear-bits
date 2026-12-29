import { useCallback, useState, type MutableRefObject } from 'react';
import type { Catalog } from '@/content/catalog';
import type { PlansRepository } from './data/planRepository';
import { isPrepPlanArchived, type PrepPlanSummary } from './data/prepPlansApi';
import {
  FREE_PRACTICE_TEMPLATE_ID,
  findPlanIdFromTemplate,
  isFreePracticeTemplate,
  resolvableTemplateItemIds,
  type PlanTemplateView,
} from './data/planTemplatesApi';

type PushToast = (message: string, tone?: 'good' | 'bad') => void;

export interface UsePlanTemplateActionsOptions {
  repo: PlansRepository;
  catalog: Catalog;
  loading: boolean;
  audience: string;
  audienceRef: MutableRefObject<string>;
  freeTemplate: PlanTemplateView | null | undefined;
  plansLocked: boolean;
  promptPlansUpgrade: () => void;
  currentSummaries: () => Promise<PrepPlanSummary[]>;
  restoreIfArchived: (summaries: readonly PrepPlanSummary[], planId: string) => Promise<void>;
  handleStart: (planId: string, stage?: 'overview' | 'run') => Promise<void>;
  handleView: (planId: string, opts?: { fromUrl?: boolean; retry?: boolean }) => Promise<void>;
  push: PushToast;
}

export function usePlanTemplateActions({
  repo,
  catalog,
  loading,
  audience,
  audienceRef,
  freeTemplate,
  plansLocked,
  promptPlansUpgrade,
  currentSummaries,
  restoreIfArchived,
  handleStart,
  handleView,
  push,
}: UsePlanTemplateActionsOptions) {
  const [creatingTemplate, setCreatingTemplate] = useState<string | null>(null);

  const handleUseTemplate = useCallback(
    async (template: PlanTemplateView, stage?: 'overview') => {
      if (loading || creatingTemplate) return;
      if (plansLocked && !isFreePracticeTemplate(template)) return promptPlansUpgrade();
      setCreatingTemplate(template.id);
      try {
        const itemIds = isFreePracticeTemplate(template)
          ? resolvableTemplateItemIds(template.itemIds, catalog)
          : [...template.itemIds];
        if (itemIds.length === 0) {
          push("These problems aren't available offline yet.", 'bad');
          return;
        }
        // Reuse an unfinished set rather than stacking another identical copy
        // in the queue. A finished or archived curated set may be started
        // fresh; the Free Practice set always resumes its one durable copy,
        // bringing it back out of the archive first.
        const summaries = await currentSummaries();
        if (audienceRef.current !== audience) return;
        const existingId = findPlanIdFromTemplate(
          isFreePracticeTemplate(template)
            ? summaries
            : summaries.filter(
                (plan) => plan.completedCount < plan.itemCount && !isPrepPlanArchived(plan),
              ),
          template.id,
        );
        if (existingId) {
          if (isFreePracticeTemplate(template)) {
            await restoreIfArchived(summaries, existingId);
            const existing = await repo.get(existingId);
            if (existing) {
              const saved = new Set(existing.items.map((item) => item.itemId));
              if (itemIds.some((itemId) => !saved.has(itemId))) {
                const refreshed = await repo.refreshFreePractice(existingId, itemIds);
                if (!refreshed) throw new Error('Free Practice refresh failed');
              }
            }
            if (stage === 'overview') await handleView(existingId);
            else await handleStart(existingId);
          } else await handleView(existingId);
          return;
        }
        // Only items the client catalog can resolve are creatable; if none
        // resolve, bail instead of creating a dead plan. Every template keeps
        // its locked rows so the preview stays complete; the Free Practice view
        // has already removed anything a free ACCOUNT cannot open, and keeps
        // the rest — a guest creates the whole list and the steps beyond their
        // taste window render locked, so signing in later completes the plan
        // they already have instead of finding it short.
        const created = await repo.create(template.title, itemIds, {
          origin: 'template',
          sourceTemplateId: template.id,
        });
        if (isFreePracticeTemplate(template) && stage !== 'overview') await handleStart(created.id);
        else await handleView(created.id);
      } catch {
        push(
          isFreePracticeTemplate(template)
            ? "Couldn't start the free Practice set. Try again."
            : "Couldn't create the session. Try again.",
          'bad',
        );
      } finally {
        setCreatingTemplate(null);
      }
    },
    [
      creatingTemplate,
      loading,
      catalog,
      repo,
      currentSummaries,
      restoreIfArchived,
      handleStart,
      handleView,
      push,
      audience,
      audienceRef,
      plansLocked,
      promptPlansUpgrade,
    ],
  );

  /**
   * "Start the free Practice set", raised from another surface. Routed through
   * the same resume-or-create path as the hub hero so the two entry points
   * cannot disagree about whether the learner already has a copy.
   */
  const handleStartFreePractice = useCallback(async () => {
    if (freeTemplate) {
      await handleUseTemplate(freeTemplate);
      return;
    }
    // Templates still in flight, or unpublished by an operator: resume an
    // existing copy rather than dead-ending a request the learner just made.
    const summaries = await currentSummaries();
    if (audienceRef.current !== audience) return;
    const existingId = findPlanIdFromTemplate(summaries, FREE_PRACTICE_TEMPLATE_ID);
    if (existingId) {
      await restoreIfArchived(summaries, existingId);
      await handleStart(existingId);
      return;
    }
    push("Couldn't start the free Practice set. Try again.", 'bad');
  }, [
    freeTemplate,
    handleUseTemplate,
    currentSummaries,
    restoreIfArchived,
    handleStart,
    push,
    audience,
    audienceRef,
  ]);

  return { creatingTemplate, handleUseTemplate, handleStartFreePractice };
}
