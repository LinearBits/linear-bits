import {
  ArrowDownUpIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  CopyIcon,
  EraserIcon,
  FileInputIcon,
  GaugeIcon,
  GitMergeIcon,
  HandIcon,
  ListPlusIcon,
  NetworkIcon,
  SlidersHorizontalIcon,
  UserRoundCheckIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import { IDEA_META_VALUE_LIMIT, type IdeaNotePreset } from './ideaBoardDocument';
import {
  appendMetricHistory,
  formatMetricValue,
  inputTierFor,
  metricConfig,
  metricInputs,
  metricSummary,
  parentTierFor,
  rollupMetric,
} from './ideaMetricNode';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import { readScorecardDraft } from './scorecardDraft';
import { dockPanelForTool } from './ideaInterviewPanels';
import { readStudioRubric } from '../console/studioStore';

/** An input or evidence card on the left that points into this one (weight 1, "supports"). */
function addFeeder(
  { note, board, env }: IdeaNodeBodyProps,
  preset: IdeaNotePreset,
  label: string,
): string | undefined {
  if (!board.canEdit) return undefined;
  return env.addLinked(
    note.id,
    { color: note.color, ...preset },
    { side: 'left', label, direction: 'into', style: { weight: 1, relation: 'supports' } },
  );
}

export function buildMetricActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const config = metricConfig(note);
  const rollup = rollupMetric(
    note.id,
    metricInputs(note, board.notes, env.runtime),
    board.links,
    env.runtime,
  );
  const title =
    note.title || (config.tier === 'criterion' ? 'Untitled criterion' : 'Untitled metric');
  const criterion = config.tier === 'criterion';
  const scored = criterion || config.agg === 'score';
  const childTier = inputTierFor(config.tier);
  const parentTier = parentTierFor(config.tier);
  const summary = () => `${title}: ${metricSummary(note, rollup)}`;

  const actions: IdeaNodeAction[] = [
    {
      id: 'edit',
      label: criterion ? 'Edit criterion' : 'Edit metric',
      icon: SlidersHorizontalIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'log',
      label: 'Log reading',
      icon: ListPlusIcon,
      group: 'edit',
      primary: !criterion,
      disabled: !canEdit || rollup.value === null,
      run: () => {
        if (rollup.value === null) return;
        const history = appendMetricHistory(config.history, rollup.value);
        if (history.length > IDEA_META_VALUE_LIMIT) {
          env.notify('This metric has too many readings to log another — clear some first');
          return;
        }
        board.checkpoint();
        board.setNoteMeta(note.id, { history });
        const count = history.split(',').length;
        env.notify(
          `Logged ${formatMetricValue(rollup.value, config)} · ${count} ${count === 1 ? 'reading' : 'readings'}`,
        );
      },
    },
    {
      id: 'add-input',
      label: scored ? 'Add score input' : 'Add input metric',
      icon: NetworkIcon,
      group: 'create',
      primary: !criterion,
      disabled: !canEdit,
      run: () => {
        const meta: Record<string, string | number> = {
          tier: childTier,
          agg: childTier === 'kpi' ? 'sum' : 'manual',
        };
        if (scored) meta.scale = config.scale ?? 4;
        else if (config.unit && config.agg !== 'count') meta.unit = config.unit;
        addFeeder(
          props,
          { kind: 'metric', title: scored ? 'Score input' : 'Input metric', meta },
          'input',
        );
      },
    },
    {
      id: 'add-evidence',
      label: 'Add evidence',
      icon: FileInputIcon,
      group: 'create',
      primary: criterion,
      disabled: !canEdit,
      run: () => {
        addFeeder(
          props,
          { kind: 'idea', title: 'Evidence', tags: ['evidence'], color: 'mint' },
          'evidence',
        );
      },
    },
    ...(parentTier === null
      ? []
      : [
          {
            id: 'roll-up',
            label:
              parentTier === 'kpi'
                ? 'Roll up into a KPI'
                : criterion
                  ? 'Roll up into a hire signal'
                  : 'Roll up into the north star',
            icon: GitMergeIcon,
            group: 'create' as const,
            disabled: !canEdit,
            run: () => {
              const meta: Record<string, string | number> = {
                tier: parentTier,
                agg: scored ? 'score' : 'sum',
              };
              if (scored) meta.scale = config.scale ?? 4;
              else if (config.unit) meta.unit = config.unit;
              env.addLinked(
                note.id,
                {
                  kind: 'metric',
                  title: criterion ? 'Hire signal' : parentTier === 'kpi' ? 'KPI' : 'North star',
                  meta,
                },
                { side: 'right', label: 'rolls up' },
              );
            },
          },
        ]),
    {
      id: 'invert',
      label: 'Lower is better',
      icon: ArrowDownUpIcon,
      group: 'edit',
      active: config.invert,
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { invert: config.invert ? null : true });
      },
    },
    {
      id: 'clear-history',
      label: 'Clear readings',
      icon: EraserIcon,
      group: 'edit',
      disabled: !canEdit || config.history.length === 0,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { history: null });
      },
    },
    {
      id: 'score-room',
      label: 'Score with the room',
      icon: HandIcon,
      group: 'session',
      primary: criterion,
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'poll',
                kind: 'fist',
                question: criterion
                  ? `Fist of five: how strong is the evidence for ${title}?`
                  : `Fist of five: how are we tracking on ${title}?`,
              },
            ],
            open: 'polls',
          },
          'Fist-of-five poll started',
        ),
    },
  ];

  if (config.tier === 'north-star') {
    actions.push({
      id: 'hire-poll',
      label: 'Hire / no-hire poll',
      icon: UserRoundCheckIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [{ type: 'poll', kind: 'hire', question: `Hire signal: ${title}` }],
            open: 'polls',
          },
          'Hire poll started',
        ),
    });
  }

  actions.push({
    id: 'share-notes',
    label: 'Share in Session Notes',
    icon: ClipboardListIcon,
    group: 'session',
    run: () =>
      env.sendToToolkit(
        { intents: [{ type: 'note', list: 'decisions', text: summary() }] },
        'Shared in Session Notes → Decisions',
      ),
  });

  if (scored) {
    actions.push({
      id: 'import-score',
      label: 'Import scorecard score',
      icon: ClipboardCheckIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        const wanted = title.trim().toLowerCase();
        let score: number | undefined;
        let scale = config.scale ?? 4;
        if (dockPanelForTool('rubric', undefined, env.runtime)) {
          const criterionEntry = readStudioRubric(env.runtime)?.find(
            (entry) => entry.label.trim().toLowerCase() === wanted,
          );
          score = criterionEntry && criterionEntry.score > 0 ? criterionEntry.score : undefined;
          scale = 5;
        } else {
          const draft = readScorecardDraft();
          const label = draft
            ? Object.keys(draft.scores).find((key) => key.trim().toLowerCase() === wanted)
            : undefined;
          score = label && draft ? draft.scores[label] : undefined;
        }
        if (typeof score !== 'number' || !Number.isFinite(score)) {
          env.notify(`No scorecard score for “${title}” yet`);
          return;
        }
        board.checkpoint();
        board.setNoteMeta(note.id, { value: score, scale });
        env.notify(`Imported ${score} / ${scale} from the scorecard`);
      },
    });
  }

  actions.push(
    {
      id: 'scorecard',
      label: 'Open scorecard',
      icon: GaugeIcon,
      group: 'app',
      run: () => env.openTool('rubric'),
    },
    {
      id: 'copy',
      label: 'Copy summary',
      icon: CopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(summary()).then((ok) =>
          env.notify(ok ? 'Metric summary copied' : 'Could not reach the clipboard'),
        );
      },
    },
  );
  return actions;
}
