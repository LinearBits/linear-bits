import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useTemplateLibrary } from '@/lib/templates';
import { TIMER_TEMPLATES } from './timerTemplates';
import type { TimerStage } from './timerLogic';

export interface TimerPayload {
  stages: Omit<TimerStage, 'id'>[];
}

const TIMER_DEFINITIONS: readonly TemplateDefinition<TimerPayload>[] = TIMER_TEMPLATES.map(
  ({ id, label, blurb, category, stages }) => ({
    id,
    title: label,
    description: blurb,
    category,
    payload: { stages },
  }),
);

export function useTimerLibrary() {
  return useTemplateLibrary<TimerPayload>('learn', 'interview-timers', TIMER_DEFINITIONS);
}
