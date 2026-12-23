import { countLabel } from '@/lib/utils/plural';
import { draftRawFromPlainText } from '@linearbits/draft-editor/raw';
import { PanelRightIcon, PinIcon, PinOffIcon, SquareDashedMousePointerIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { TOOLKIT_CATALOG, type ToolkitToolId } from '../../toolkit/toolkitCatalog';
import {
  pinTool,
  requestToolPanel,
  unpinTool,
  useRailAvailable,
  useToolPin,
} from '../boardToolRail';
import { useBoardAppearance } from '../ideaBoardAppearance';
import type { IdeaColor, IdeaKind, IdeaNote, IdeaSection, IdeaShape } from '../ideaBoardDocument';
import { IDEA_SECTION_LABEL_LIMIT, IDEA_TITLE_LIMIT } from '../ideaBoardDocument';
import { batchBoardWrites } from '../ideaBoardPresets';
import { nodeKind, referenceCodeHidden } from '../ideaNodeKinds';
import { useNodeKindStatus } from '../ideaNodeLoader';
import { useBoardViewer } from '../ideaBoardViewer';
import type { IdeaNodeBodyProps } from '../ideaNodeTypes';
import { IDEA_SHAPE_OPTIONS, shapeAllowed } from '../IdeaNoteShape';
import {
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
  SettingsText,
} from '../IdeaSettingsControls';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import { ColorSwatches } from './ColorSwatches';
import { EDIT_HINT, kindDescription, STATUSES, TEXT_KINDS } from './settingsConstants';

export function CardPanel({
  props,
  onMoveToSection,
}: {
  props: IdeaNodeBodyProps;
  onMoveToSection?: ((noteId: string, sectionId: string | null) => void) | undefined;
}) {
  const { note, board } = props;
  const runtime = useAppRuntime();
  // The kind's own options arrive with its module.
  useNodeKindStatus(note.kind);
  const module = nodeKind(note.kind, runtime);
  const canEdit = board.canEdit;
  const viewer = useBoardViewer();
  // A guest cannot retype a code card the interviewer locked (or the room's code),
  // and nobody retypes a reference solution they may not read (its code would show).
  const codeLocked =
    referenceCodeHidden(note, runtime) ||
    (note.kind === 'code' &&
      viewer.role === 'guest' &&
      (note.meta.locked === true || !viewer.policy.codeEditable));
  const Settings = module.Settings;
  const update = (patch: Parameters<IdeaBoardApi['updateNote']>[1]) => {
    board.checkpoint();
    board.updateNote(note.id, patch);
  };
  return (
    <>
      {!canEdit ? (
        <p className="idea-settings__lead">View only: you can read these settings.</p>
      ) : null}
      {TEXT_KINDS.includes(note.kind) ? (
        <SettingsRow label="Type" hint="Text cards and code switch type and keep their text">
          <SettingsSelect
            label="Card type"
            value={note.kind}
            options={TEXT_KINDS.map((kind) => ({ value: kind, label: nodeKind(kind).label }))}
            disabled={!canEdit || codeLocked}
            onChange={(kind) => {
              board.checkpoint();
              // Code edits the plain text; text cards read their rich text
              // first, so leaving code rebuilds it from what the code holds.
              if (note.kind === 'code' && kind !== 'code')
                board.updateNoteRich(note.id, draftRawFromPlainText(note.body));
              board.updateNote(note.id, { kind });
            }}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Title">
        <SettingsText
          label="Card title"
          value={note.title}
          disabled={!canEdit}
          maxLength={IDEA_TITLE_LIMIT}
          placeholder="Untitled"
          onCommit={(title) => update({ title })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <ColorSwatches
          label="Card color"
          value={note.color}
          disabled={!canEdit}
          onChange={(color) => color && update({ color })}
        />
      </SettingsRow>
      {shapeAllowed(note.kind) ? (
        <SettingsRow label="Shape">
          <SettingsSelect
            label="Card shape"
            value={note.shape}
            options={IDEA_SHAPE_OPTIONS}
            disabled={!canEdit}
            onChange={(shape: IdeaShape) => update({ shape })}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Status">
        <SettingsSegmented
          label="Status"
          value={note.status}
          options={STATUSES}
          disabled={!canEdit}
          onChange={(status) => update({ status })}
        />
      </SettingsRow>
      <SettingsRow label="Focus" hint="Starred cards stand out and lead the outline">
        <SettingsSwitch
          label="Focus"
          checked={note.priority}
          disabled={!canEdit}
          onChange={(priority) => update({ priority })}
        />
      </SettingsRow>
      <SettingsRow label="Owner">
        <SettingsText
          label="Owner"
          value={note.assignee}
          disabled={!canEdit}
          maxLength={60}
          placeholder="Nobody"
          onCommit={(assignee) => update({ assignee: assignee.trim() })}
        />
      </SettingsRow>
      {onMoveToSection ? (
        <SettingsRow label="Section">
          <SettingsSelect
            label="Section"
            value={note.sectionId ?? ''}
            options={[
              { value: '', label: board.sections.length ? 'No section' : 'No sections yet' },
              ...board.sections.map((item) => ({
                value: item.id,
                label: item.title || 'Untitled section',
              })),
            ]}
            disabled={!canEdit || (!board.sections.length && !note.sectionId)}
            onChange={(sectionId) => onMoveToSection(note.id, sectionId || null)}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Tags" hint="Comma separated">
        <SettingsText
          label="Tags"
          value={note.tags.join(', ')}
          disabled={!canEdit}
          maxLength={240}
          placeholder="None"
          onCommit={(text) =>
            update({
              tags: [
                ...new Set(
                  text
                    .split(',')
                    .map((tag) => tag.trim().replace(/^#/, ''))
                    .filter(Boolean),
                ),
              ].slice(0, 12),
            })
          }
        />
      </SettingsRow>
      {Settings ? (
        <div className="idea-settings__kind" role="group" aria-label={`${module.label} options`}>
          <div className="idea-settings__subhead">{module.label} options</div>
          <Settings {...props} />
        </div>
      ) : null}
      <p className="idea-settings__lead">
        Added by {note.author || 'a teammate'}
        {note.votes.length ? ` · ${countLabel(note.votes.length, 'vote')}` : ''}.{' '}
        {board.isSolo
          ? 'Changes save on this device.'
          : note.visibility === 'private'
            ? 'Only you see this card.'
            : note.visibility
              ? 'Only the host sees this card.'
              : 'Changes save for everyone on this board.'}
      </p>
    </>
  );
}

export function SectionPanel({ board, section }: { board: IdeaBoardApi; section: IdeaSection }) {
  const canEdit = board.canEdit;
  const members = board.notes.filter((note) => note.sectionId === section.id).length;
  const update = (patch: Parameters<IdeaBoardApi['updateSection']>[1]) => {
    board.checkpoint();
    board.updateSection(section.id, patch);
  };
  return (
    <>
      <p className="idea-settings__lead">
        {members === 1 ? '1 card' : `${members} cards`} in this section.
      </p>
      <SettingsRow label="Title">
        <SettingsText
          label="Section title"
          value={section.title}
          disabled={!canEdit}
          maxLength={IDEA_TITLE_LIMIT}
          placeholder="Untitled section"
          onCommit={(title) => update({ title })}
        />
      </SettingsRow>
      <SettingsRow label="Phase tag" hint="Short label on the frame">
        <SettingsText
          label="Phase tag"
          value={section.label}
          disabled={!canEdit}
          maxLength={IDEA_SECTION_LABEL_LIMIT}
          placeholder="None"
          onCommit={(label) => update({ label })}
        />
      </SettingsRow>
      <SettingsRow label="Description">
        <SettingsText
          label="Section description"
          value={section.description}
          disabled={!canEdit}
          maxLength={280}
          placeholder="None"
          onCommit={(description) => update({ description })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <ColorSwatches
          label="Section color"
          value={section.color}
          disabled={!canEdit}
          onChange={(color) => color && update({ color })}
        />
      </SettingsRow>
      <SettingsRow label="Collapsed" hint="Fold to the header; links attach to the frame">
        <SettingsSwitch
          label="Collapsed"
          checked={section.collapsed}
          disabled={!canEdit}
          onChange={(collapsed) => update({ collapsed })}
        />
      </SettingsRow>
      <SettingsRow label="Stacked" hint="Fan the cards into a deck">
        <SettingsSwitch
          label="Stacked"
          checked={!!section.stacked}
          disabled={!canEdit}
          onChange={(stacked) => update({ stacked })}
        />
      </SettingsRow>
    </>
  );
}

export function KindPanel({
  kind,
  board,
  cardProps,
  onSelectCards,
}: {
  kind: IdeaKind;
  board: IdeaBoardApi;
  cardProps?: IdeaNodeBodyProps | null | undefined;
  onSelectCards?: ((ids: string[]) => void) | undefined;
}) {
  const runtime = useAppRuntime();
  useNodeKindStatus(kind);
  const module = nodeKind(kind, runtime);
  const [appearance, setAppearance] = useBoardAppearance();
  // `board.notes` is the page on screen: say so once the board has pages.
  const ofKind = board.notes.filter((note: IdeaNote) => note.kind === kind);
  const scope = (board.pages?.length ?? 0) > 1 ? 'page' : 'board';
  const description = kindDescription(kind);
  const setColor = (color: IdeaColor | undefined) => {
    const next = { ...appearance.kindColors };
    if (color) next[kind] = color;
    else delete next[kind];
    setAppearance({ kindColors: next });
  };
  const recolor = (color: IdeaColor) => {
    if (!ofKind.length) return;
    board.checkpoint();
    batchBoardWrites(board, () => {
      for (const note of ofKind) if (note.color !== color) board.updateNote(note.id, { color });
    });
  };
  const Settings = module.Settings;
  return (
    <>
      {description ? <p className="idea-settings__lead">{description}</p> : null}
      <SettingsRow label="New cards start" hint="Your default color for this kind">
        <ColorSwatches
          label={`${module.label} default color`}
          value={appearance.kindColors[kind]}
          allowDefault
          onChange={setColor}
        />
      </SettingsRow>
      <SettingsRow label="Default size">
        <span className="idea-settings__value">
          {module.size.width} × {module.size.height}
          {` (min ${module.minSize.width} × ${module.minSize.height})`}
        </span>
      </SettingsRow>
      <SettingsRow label="Editing">
        <span className="idea-settings__value">{EDIT_HINT[module.edit]}</span>
      </SettingsRow>
      <SettingsRow
        label={`On this ${scope}`}
        hint={ofKind.length === 1 ? '1 card' : `${ofKind.length} cards`}
      >
        <div className="idea-settings__inline">
          <button
            tabIndex={!ofKind.length || !onSelectCards ? -1 : 0}
            type="button"
            className="idea-settings__btn"
            disabled={!ofKind.length || !onSelectCards}
            onClick={() => onSelectCards?.(ofKind.map((note) => note.id))}
          >
            <SquareDashedMousePointerIcon size={12} aria-hidden />
            Select all
          </button>
        </div>
      </SettingsRow>
      <SettingsRow label="Recolor all" hint={`Every card of this kind on this ${scope}`}>
        <ColorSwatches<IdeaColor>
          label={`Recolor every ${module.label.toLowerCase()}`}
          value={undefined}
          disabled={!board.canEdit || !ofKind.length}
          onChange={(color) => color && recolor(color)}
        />
      </SettingsRow>
      {Settings && cardProps?.note.kind === kind ? (
        <div className="idea-settings__kind" role="group" aria-label={`${module.label} options`}>
          <div className="idea-settings__subhead">
            Selected card: {cardProps.note.title || 'Untitled'}
          </div>
          <Settings {...cardProps} />
        </div>
      ) : null}
    </>
  );
}

export function ToolPanel({ tool }: { tool: ToolkitToolId }) {
  const config = TOOLKIT_CATALOG.find((entry) => entry.id === tool)!;
  // The same pin state the rail shows: mine, or the host's for everyone.
  const { pinned, personal, forEveryone } = useToolPin(tool);
  const railAvailable = useRailAvailable();
  const sharing =
    config.shared === 'everyone'
      ? 'Everyone in the room uses it together.'
      : config.shared === 'facilitator'
        ? 'The facilitator runs it; others follow.'
        : 'Private to you; never shared.';
  return (
    <>
      <p className="idea-settings__lead">{config.description}</p>
      <SettingsRow label="Who uses it">
        <span className="idea-settings__value">{sharing}</span>
      </SettingsRow>
      {railAvailable ? (
        <>
          <SettingsRow
            label="Pinned to my rail"
            hint={
              forEveryone && !personal
                ? 'The host pinned it for everyone'
                : "A button on the board's right edge"
            }
          >
            <SettingsSwitch
              label="Pinned to my rail"
              checked={pinned}
              disabled={forEveryone && !personal}
              onChange={(next) => (next ? pinTool(tool) : unpinTool(tool))}
            />
          </SettingsRow>
          <div className="idea-settings__foot">
            <button
              tabIndex={0}
              type="button"
              className="idea-settings__btn"
              onClick={() => requestToolPanel(tool)}
            >
              <PanelRightIcon size={12} aria-hidden />
              Open panel
            </button>
            {forEveryone && !personal ? null : (
              <button
                tabIndex={0}
                type="button"
                className="idea-settings__btn"
                onClick={() => (pinned ? unpinTool(tool) : requestToolPanel(tool, { pin: true }))}
              >
                {pinned ? <PinOffIcon size={12} aria-hidden /> : <PinIcon size={12} aria-hidden />}
                {pinned ? 'Unpin' : 'Pin and open'}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="idea-settings__lead">The tool rail is not shown on this board.</p>
      )}
    </>
  );
}
