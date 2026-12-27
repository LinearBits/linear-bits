import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useTemplateLibrary } from '@/lib/templates';
import type { RetroColumn } from './retroLogic';
import { RETRO_TEMPLATES } from './retroTemplates';

export interface RetroPayload {
  columns: Pick<RetroColumn, 'title' | 'hint'>[];
}

const RETRO_DEFINITIONS: readonly TemplateDefinition<RetroPayload>[] = RETRO_TEMPLATES.map(
  ({ id, label, blurb, category, columns }) => ({
    id,
    title: label,
    description: blurb,
    category,
    payload: { columns: columns.map(({ title, hint }) => ({ title, hint })) },
  }),
);

export function useRetroLibrary() {
  return useTemplateLibrary<RetroPayload>('learn', 'interview-retros', RETRO_DEFINITIONS);
}
