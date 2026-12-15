import { useMemo } from 'react';
import { useCatalogItem } from '@/content/catalogStore';
import { listProblemAnimations } from '@/content/problemAnimations';
import { useWorkspacePlugin } from '@/hooks/useWorkspacePlugin';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { resolveAnimationId } from './ideaAnimationNode';
import type { IdeaNote } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect } from './IdeaSettingsControls';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const isString = (value: unknown): value is string => typeof value === 'string';

/** The example the room plays; reads the replay's inputs, so only for a readable replay. */
function AnimationInputSetting({
  animationId,
  note,
  board,
}: {
  animationId: string;
  note: IdeaNote;
  board: IdeaBoardApi;
}) {
  const { plugin, pluginLoading, pluginError } = useWorkspacePlugin(animationId);
  const [wanted, setInputId] = useSharedNoteMeta(note, board, 'input', '', isString);
  const inputs = plugin?.inputs ?? [];
  const value = inputs.some((entry) => entry.id === wanted) ? wanted : (inputs[0]?.id ?? '');
  return (
    <SettingsRow
      label="Example input"
      hint={
        pluginLoading
          ? 'Loading the replay…'
          : pluginError || !plugin
            ? 'Replay unavailable'
            : inputs.length > 1
              ? 'The input the room steps through'
              : 'This replay has one example'
      }
    >
      {inputs.length ? (
        <SettingsSelect
          label="Example input"
          value={value}
          options={inputs.map((entry, index) => ({
            value: entry.id,
            label: entry.label || `Example ${index + 1}`,
          }))}
          disabled={!board.canEdit || inputs.length < 2}
          onChange={setInputId}
        />
      ) : null}
    </SettingsRow>
  );
}

export function AnimationSettings({ note, board }: IdeaNodeBodyProps) {
  const item = useCatalogItem(note.referenceId);
  const access = useAppEntityAccess(item ? { type: 'catalog', itemId: item.id } : null);
  const animations = useMemo(() => (item ? listProblemAnimations(item) : []), [item]);
  const animationId = resolveAnimationId(note, animations);
  if (!item || !animationId) {
    return (
      <SettingsRow
        label="Replay"
        hint={item ? 'This problem has no replay yet' : 'This card is not tied to a problem'}
      >
        {null}
      </SettingsRow>
    );
  }
  return (
    <>
      <SettingsRow
        label="Replay"
        hint={animations.length > 1 ? 'Which of the problem’s replays plays' : 'Only one replay'}
      >
        <SettingsSelect
          label="Replay"
          value={animationId}
          options={animations.map((entry) => ({
            value: entry.id,
            label: entry.variant ?? entry.title ?? 'Replay',
          }))}
          disabled={!board.canEdit || animations.length < 2}
          onChange={(next) => {
            if (next === animationId) return;
            board.checkpoint();
            board.setNoteMeta(note.id, { animation: next, step: null, input: null });
          }}
        />
      </SettingsRow>
      {access.read ? (
        <AnimationInputSetting
          key={animationId}
          animationId={animationId}
          note={note}
          board={board}
        />
      ) : (
        <SettingsRow
          label="Example input"
          hint={lockedLine(access.reason ?? 'plan', 'replay', access.pending)}
        >
          {null}
        </SettingsRow>
      )}
    </>
  );
}
