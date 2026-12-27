/** Session plans for a study board: browse, fill in, and keep your own. Loaded when first opened. */
import type { TemplateValues } from '@linearbits/shared/templates';
import { useTemplateLibrary } from '@/lib/templates';
import { countLabel } from '@/lib/utils/plural';
import type { TemplatesMode } from '../templates/RowTemplates';
import { TextTemplates } from '../templates/TextTemplates';
import {
  STUDY_PLAN_CATEGORIES,
  STUDY_PLAN_TEMPLATES,
  STUDY_PLAN_VARIABLES,
  readPlanSteps,
} from './studyPlanTemplates';

const PARTS = [
  {
    key: 'goal',
    label: 'Goal',
    multiline: true,
    placeholder: 'Write {{topic}} from memory by the end of the session.',
    optional: true,
  },
  {
    key: 'steps',
    label: 'Steps, one on each line',
    multiline: true,
    placeholder: 'Explain the idea out loud\nSolve two problems\nCompare solutions',
  },
];

export interface StudyPlan {
  goal: string;
  steps: string[];
}

export function StudyPlanDialog({
  mode,
  context,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly context: TemplateValues;
  readonly current: StudyPlan;
  readonly onUse: (plan: StudyPlan, title: string) => void;
  readonly onClose: () => void;
}) {
  const view = useTemplateLibrary('learn', 'study-plans', STUDY_PLAN_TEMPLATES);
  return (
    <TextTemplates
      mode={mode}
      noun="session plan"
      title="Session plans"
      description="A goal and steps. What is already on the board stays."
      view={view}
      categories={STUDY_PLAN_CATEGORIES}
      parts={PARTS}
      suggestedVariables={STUDY_PLAN_VARIABLES}
      current={{ goal: current.goal, steps: current.steps.join('\n') }}
      context={context}
      contextLabel="From this board"
      createLabel="New plan"
      useLabel="Add to board"
      renderMeta={({ payload }) => countLabel(readPlanSteps(payload['steps']).length, 'step')}
      previewText={(payload) =>
        [
          payload['goal'],
          readPlanSteps(payload['steps'])
            .map((step, index) => `${index + 1}. ${step}`)
            .join('\n'),
        ]
          .filter(Boolean)
          .join('\n\n')
      }
      onUse={(payload, template) =>
        onUse(
          { goal: (payload['goal'] ?? '').trim(), steps: readPlanSteps(payload['steps']) },
          template.title,
        )
      }
      onClose={onClose}
    />
  );
}
