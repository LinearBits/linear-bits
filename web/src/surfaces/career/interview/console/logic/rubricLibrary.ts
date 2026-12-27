/** Scorecard templates: the built-in ones and the ones an interviewer saved. */
import { useMemo } from 'react';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import { templateLibrary, useTemplateLibrary } from '@/lib/templates';
import {
  RUBRIC_TEMPLATES,
  getRubricTemplate,
  type RubricTemplate,
  type RubricTemplateCriterion,
} from './rubricTemplates';

const RUBRIC_SURFACE = 'interview-rubrics';

export const RUBRIC_MAX_CRITERIA = 12;
export const RUBRIC_MAX_WEIGHT = 5;

export interface RubricPayload {
  criteria: RubricTemplateCriterion[];
}

export const RUBRIC_DEFINITIONS: readonly TemplateDefinition<RubricPayload>[] =
  RUBRIC_TEMPLATES.map(({ id, label, description, category, when, criteria }) => ({
    id,
    title: label,
    description,
    category,
    when,
    payload: { criteria },
  }));

/** Stored data is shared between app versions: keep only what a scorecard can use. */
export function readRubricCriteria(payload: unknown): RubricTemplateCriterion[] {
  const raw = (payload as Partial<RubricPayload> | null)?.criteria;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .flatMap((item: Partial<RubricTemplateCriterion> | null) => {
      const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 80) : '';
      // Scores are kept by name, so a second criterion with the same name would share its score.
      if (!label || seen.has(label)) return [];
      seen.add(label);
      const weight = Math.round(Number(item?.weight));
      const lookFor = typeof item?.lookFor === 'string' ? item.lookFor.trim().slice(0, 160) : '';
      return [
        {
          label,
          weight: Number.isFinite(weight) ? Math.min(RUBRIC_MAX_WEIGHT, Math.max(1, weight)) : 1,
          ...(lookFor ? { lookFor } : {}),
        },
      ];
    })
    .slice(0, RUBRIC_MAX_CRITERIA);
}

function savedRubric(item: SavedTemplate): RubricTemplate | null {
  const criteria = readRubricCriteria(item.payload);
  if (criteria.length === 0) return null;
  return {
    id: item.id,
    label: item.title,
    description: item.description ?? '',
    category: item.category,
    when: item.when,
    criteria,
  };
}

function resolve(saved: readonly SavedTemplate[], id: string | null | undefined): RubricTemplate {
  const own = saved.find((item) => item.id === id);
  return (own && savedRubric(own)) ?? getRubricTemplate(id);
}

/** Any scorecard template by id. One that was deleted reads as the balanced scorecard. */
export function findRubricTemplate(id: string | null | undefined): RubricTemplate {
  return resolve(templateLibrary('learn', RUBRIC_SURFACE).getState().items, id);
}

export function useRubricLibrary() {
  return useTemplateLibrary<RubricPayload>('learn', RUBRIC_SURFACE, RUBRIC_DEFINITIONS);
}

/** Built-in templates first, then saved ones, for the scorecard pickers. */
export function useRubricTemplates(): {
  builtIn: readonly RubricTemplate[];
  saved: readonly RubricTemplate[];
  all: readonly RubricTemplate[];
} {
  const { saved } = useRubricLibrary();
  return useMemo(() => {
    const own = saved.flatMap((item) => savedRubric(item) ?? []);
    return { builtIn: RUBRIC_TEMPLATES, saved: own, all: [...own, ...RUBRIC_TEMPLATES] };
  }, [saved]);
}

export function useRubricTemplate(id: string | null | undefined): RubricTemplate {
  const { saved } = useRubricLibrary();
  return useMemo(() => resolve(saved, id), [id, saved]);
}
