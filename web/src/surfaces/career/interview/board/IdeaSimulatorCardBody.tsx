/**
 * Topic Simulator card (`kind: 'simulator'`) on the Ideas Board canvas.
 *
 * Renders any interactive simulator unit from the unified 26-simulator stack,
 * persists parameter adjustments and simulator selection in `note.meta` /
 * `note.referenceId`, and links directly to its companion article.
 */
import { BookOpenIcon, CopyIcon, FileTextIcon, HelpCircleIcon, RotateCcwIcon } from 'lucide-react';
import { copyText } from '@/platform/clipboard';
import { SimulatorUnitView } from '@/surfaces/learning/article-studio/SimulatorUnitView';
import {
  DEFAULT_SIMULATOR_ID,
  getSimulatorSpec,
  SIMULATOR_STACK,
} from '@/surfaces/learning/article-studio/simulatorStack';
import { articleHref } from '@/surfaces/learning/article-studio/shared';
import type { IdeaNote } from './ideaBoardDocument';
import { IDEA_NODE_MANIFEST } from './ideaNodeManifest';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect } from './IdeaSettingsControls';
import '@/surfaces/learning/article-studio/articleDoc.css';

function resolveSimulatorId(note: Pick<IdeaNote, 'referenceId' | 'meta'>): string {
  if (typeof note.meta.simulatorId === 'string' && note.meta.simulatorId.trim()) {
    return note.meta.simulatorId.trim();
  }
  if (note.referenceId && note.referenceId.trim()) {
    return note.referenceId.trim();
  }
  return DEFAULT_SIMULATOR_ID;
}

function readMetaValues(note: Pick<IdeaNote, 'meta'>, simulatorId: string): Record<string, number> {
  const spec = getSimulatorSpec(simulatorId);
  const values: Record<string, number> = {};
  for (const param of spec.params) {
    const raw = note.meta[`sim_${param.key}`];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      values[param.key] = raw;
    } else {
      values[param.key] = param.defaultValue;
    }
  }
  return values;
}

function SimulatorBadge({ note }: IdeaNodeBodyProps) {
  const spec = getSimulatorSpec(resolveSimulatorId(note));
  return <span className="idea-node__chip">{spec.shortTitle}</span>;
}

function SimulatorSettings({ note, board }: IdeaNodeBodyProps) {
  const activeId = resolveSimulatorId(note);
  const activeSpec = getSimulatorSpec(activeId);
  const disabled = !board.canEdit;
  return (
    <SettingsRow label={`Topic Simulator (${SIMULATOR_STACK.length})`} hint={activeSpec.formula}>
      <SettingsSelect
        label="Simulator from stack"
        value={activeSpec.id}
        disabled={disabled}
        options={SIMULATOR_STACK.map((item) => ({
          value: item.id,
          label: `[${item.category}] ${item.title}`,
        }))}
        onChange={(nextId) => {
          if (disabled) return;
          const nextSpec = getSimulatorSpec(nextId);
          board.checkpoint();
          board.updateNote(note.id, { referenceId: nextId, title: nextSpec.title });
          board.setNoteMeta(note.id, { simulatorId: nextId });
        }}
      />
    </SettingsRow>
  );
}

function simulatorActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const canEdit = board.canEdit;
  const spec = getSimulatorSpec(resolveSimulatorId(note));
  const values = readMetaValues(note, spec.id);

  return [
    {
      id: 'spawn-doc',
      label: 'Formula & simulator doc',
      icon: FileTextIcon,
      group: 'create',
      primary: true,
      disabled: !canEdit,
      run: () => {
        const blocksJson = JSON.stringify([
          {
            id: `sim-h-${spec.id}`,
            type: 'heading2',
            content: `${spec.title} (${spec.shortTitle})`,
          },
          {
            id: `sim-q-${spec.id}`,
            type: 'quote',
            content: `${spec.formula} — ${spec.takeaway}`,
          },
          {
            id: `sim-b-${spec.id}`,
            type: 'article-simulator',
            content: spec.id,
            props: {
              simulatorId: spec.id,
              title: spec.title,
              caption: spec.takeaway,
              values,
            },
          },
          {
            id: `sim-p-${spec.id}`,
            type: 'paragraph',
            content: 'Observations and threshold invariants:',
          },
        ]);
        env.addLinked(
          note.id,
          {
            kind: 'doc',
            title: `${spec.shortTitle} · Notes`,
            color: 'sky',
            blocksJson,
          },
          { side: 'right', label: 'notes' },
        );
      },
    },
    {
      id: 'spawn-question',
      label: 'Threshold invariant question',
      icon: HelpCircleIcon,
      group: 'create',
      disabled: !canEdit,
      run: () => {
        env.addLinked(
          note.id,
          {
            kind: 'question',
            title: `Invariant · ${spec.shortTitle}`,
            body: `${spec.formula}\n\n${spec.takeaway}`,
            color: 'amber',
          },
          { side: 'bottom', label: 'invariant' },
        );
      },
    },
    {
      id: 'reset-params',
      label: 'Reset parameters',
      icon: RotateCcwIcon,
      group: 'edit',
      primary: true,
      disabled: !canEdit,
      run: () => {
        const patch: Record<string, number> = {};
        for (const param of spec.params) {
          patch[`sim_${param.key}`] = param.defaultValue;
        }
        board.setNoteMeta(note.id, patch);
        env.notify(`Reset ${spec.shortTitle} parameters`);
      },
    },
    {
      id: 'copy-formula',
      label: 'Copy formula & takeaway',
      icon: CopyIcon,
      group: 'share',
      run: () => {
        const text = `${spec.title} (${spec.formula}) — ${spec.takeaway}`;
        void copyText(text).then((ok) =>
          env.notify(ok ? 'Copied simulator formula' : 'Could not access clipboard'),
        );
      },
    },
    {
      id: 'open-article',
      label: 'Open companion article',
      icon: BookOpenIcon,
      group: 'app',
      run: () => {
        window.open(articleHref(spec.articleSlug), '_blank', 'noopener,noreferrer');
      },
    },
  ];
}

function IdeaSimulatorCardBody({ note, board, far }: IdeaNodeBodyProps) {
  const simulatorId = resolveSimulatorId(note);
  const spec = getSimulatorSpec(simulatorId);
  const values = readMetaValues(note, spec.id);

  return (
    <div className="ib-sim-card" onPointerDown={(event) => event.stopPropagation()}>
      <SimulatorUnitView
        simulatorId={spec.id}
        customTitle={note.title || spec.title}
        values={values}
        surface="canvas"
        compact={far}
        onChangeValue={(key, val) => {
          if (!board.canEdit) return;
          board.checkpoint();
          board.setNoteMeta(note.id, { [`sim_${key}`]: val });
        }}
        onSelectSimulator={(nextId) => {
          if (!board.canEdit) return;
          const nextSpec = getSimulatorSpec(nextId);
          board.checkpoint();
          board.setNoteMeta(note.id, { simulatorId: nextId });
          board.updateNote(note.id, { referenceId: nextId, title: nextSpec.title });
        }}
      />
    </div>
  );
}

export const SIMULATOR_NODE: IdeaNodeKindModule = {
  ...IDEA_NODE_MANIFEST.simulator,
  Badge: SimulatorBadge,
  Body: IdeaSimulatorCardBody,
  Settings: SimulatorSettings,
  actions: simulatorActions,
  href: (note) => {
    const spec = getSimulatorSpec(resolveSimulatorId(note));
    return articleHref(spec.articleSlug);
  },
  summary: (note) => {
    const spec = getSimulatorSpec(resolveSimulatorId(note));
    return `${spec.title} (${spec.formula}) — ${spec.takeaway}`;
  },
};
