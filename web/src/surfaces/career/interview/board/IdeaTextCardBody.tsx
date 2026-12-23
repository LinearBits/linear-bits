/**
 * Text node kinds — idea (sticky), question and decision. They share a body
 * renderer; each kind adds the features that make sense for it and reaches
 * the Session Toolkit through the board bridge. Per-card display settings in
 * `meta`: `textSize` ('sm' | 'lg'; unset = medium) and `align` ('center').
 * Decisions add `options` (newline separated), `choice` and `decidedAt`.
 */
import { CheckIcon, HelpCircleIcon, MicIcon, NotebookPenIcon, ScaleIcon } from 'lucide-react';
import { checklistOf, checklistProgress } from './ideaChecklist';
import { IdeaRichInlineEditor } from './IdeaRichInlineEditor';
import type { IdeaNoteMetaPatch } from './ideaBoardDocument';
import { NOTE_PAPERS, notePaperOf, notePaperPatch, type NotePaper } from './ideaNoteFamily';
import {
  SettingsArea,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
} from './IdeaSettingsControls';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { DecisionBadge, DecisionBody } from './IdeaDecisionCardBody';
import { decisionActions, ideaActions, questionActions } from './IdeaTextCardActions';
import { TextFrame, TextPreview } from './IdeaTextViews';
import {
  CHECK_LINE,
  MAX_OPTIONS,
  OPTIONS_TEXT_LIMIT,
  decidedAgo,
  decidedAtOf,
  decisionChoice,
  decisionOptions,
  setChecklist,
  textAlignOf,
  textSizeOf,
  writeDecisionOptions,
  type TextAlign,
  type TextSize,
} from './ideaTextHelpers';
import './idea-node-text.css';

export { decidedAgo };

const VISIBLE_ITEMS = 5;

function IdeaBody(props: IdeaNodeBodyProps) {
  return (
    <TextFrame note={props.note}>
      <IdeaBodyContent {...props} />
    </TextFrame>
  );
}

function IdeaBodyContent(props: IdeaNodeBodyProps) {
  const { note, board, editing, far } = props;
  if (editing) return <IdeaRichInlineEditor {...props} placeholder="Write…" />;
  const list = checklistOf(note);
  if (!list.items.length)
    return (
      <TextPreview
        note={note}
        far={far}
        placeholder={board.canEdit ? 'Double-click or press Enter to write' : 'No details yet.'}
      />
    );
  const { done, total, ratio } = checklistProgress(list.items);
  // Lines that are not items (a lead sentence, a heading) stay readable above the list.
  const lead = note.body
    .split('\n')
    .filter((line) => line.trim() && !CHECK_LINE.test(line))
    .join(' ')
    .trim();
  return (
    <div className="idea-text idea-work">
      {lead ? <p className="idea-text__body idea-work__lead">{lead}</p> : null}
      <div className="idea-work__progress">
        <span>
          {total} {total === 1 ? 'item' : 'items'} ·{' '}
          <strong>{Math.round(ratio * 100)}% done</strong>
        </span>
        <span className="idea-work__count">
          {done}/{total}
        </span>
      </div>
      <div
        className="idea-work__bar"
        role="progressbar"
        aria-label={`${note.title || 'Checklist'} progress`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span style={{ width: `${ratio * 100}%` }} data-complete={done === total || undefined} />
      </div>
      <ul className="idea-work__items">
        {list.items.slice(0, VISIBLE_ITEMS).map((item) => (
          <li key={item.id}>
            {/* A div, not a checkbox input: a press that travels drags the card. */}
            <div
              role="checkbox"
              tabIndex={board.canEdit ? 0 : -1}
              aria-checked={item.checked}
              aria-disabled={!board.canEdit || undefined}
              className="idea-work__item"
              data-checked={item.checked || undefined}
              onClick={(event) => {
                event.stopPropagation();
                setChecklist(props, item.id);
              }}
              onKeyDown={(event) => {
                if (event.key !== ' ' && event.key !== 'Enter') return;
                event.preventDefault();
                event.stopPropagation();
                setChecklist(props, item.id);
              }}
            >
              <span className="idea-work__box" aria-hidden>
                {item.checked ? <CheckIcon size={10} strokeWidth={3} /> : null}
              </span>
              <span className="idea-work__text">{item.text || 'Untitled item'}</span>
            </div>
          </li>
        ))}
      </ul>
      {list.items.length > VISIBLE_ITEMS ? (
        <small className="idea-text__hint">+{list.items.length - VISIBLE_ITEMS} more</small>
      ) : null}
    </div>
  );
}

/** Work-item pill (To do / In progress / Done) for cards that hold a checklist. */
function IdeaBadge({ note }: IdeaNodeBodyProps) {
  const { items } = checklistOf(note);
  if (!items.length) return null;
  const { done, total } = checklistProgress(items);
  return done === total ? (
    <span className="idea-node__chip idea-node__chip--good">Done</span>
  ) : done > 0 ? (
    <span className="idea-node__chip idea-node__chip--warn">In progress</span>
  ) : (
    <span className="idea-node__chip">To do</span>
  );
}

function QuestionBody(props: IdeaNodeBodyProps) {
  return (
    <TextFrame note={props.note}>
      <QuestionBodyContent {...props} />
    </TextFrame>
  );
}

function QuestionBodyContent(props: IdeaNodeBodyProps) {
  const { note, board, editing, far } = props;
  const asked = note.meta.askedAt;
  if (editing) return <IdeaRichInlineEditor {...props} placeholder="Add context or the answer…" />;
  return (
    <div className="idea-text idea-text--question">
      <TextPreview
        note={note}
        far={far}
        placeholder={
          board.canEdit
            ? 'Double-click or press Enter to add context or the answer'
            : 'No answer yet.'
        }
      />
      {typeof asked === 'number' && note.status !== 'done' ? (
        <span className="idea-text__flag">
          <MicIcon size={10} aria-hidden /> Asked in session
        </span>
      ) : null}
    </div>
  );
}

function QuestionBadge({ note }: IdeaNodeBodyProps) {
  return note.status === 'done' ? (
    <span className="idea-node__chip idea-node__chip--good">Answered</span>
  ) : null;
}

const SIZE_OPTIONS = [
  { value: 'sm', label: 'S' },
  { value: 'md', label: 'M' },
  { value: 'lg', label: 'L' },
] as const;
const ALIGN_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
] as const;

function writeMeta(
  { note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>,
  patch: IdeaNoteMetaPatch,
) {
  board.checkpoint();
  board.setNoteMeta(note.id, patch);
}

function TextDisplaySettings(props: IdeaNodeBodyProps) {
  const { note, board } = props;
  return (
    <>
      <SettingsRow label="Text size">
        <SettingsSegmented<TextSize>
          label="Text size"
          value={textSizeOf(note)}
          options={SIZE_OPTIONS}
          disabled={!board.canEdit}
          onChange={(size) => writeMeta(props, { textSize: size === 'md' ? null : size })}
        />
      </SettingsRow>
      <SettingsRow label="Alignment">
        <SettingsSegmented<TextAlign>
          label="Text alignment"
          value={textAlignOf(note)}
          options={ALIGN_OPTIONS}
          disabled={!board.canEdit}
          onChange={(align) => writeMeta(props, { align: align === 'center' ? 'center' : null })}
        />
      </SettingsRow>
      <SettingsRow label="Paper">
        <SettingsSegmented<NotePaper>
          label="Paper"
          value={notePaperOf(note) ?? 'lined'}
          options={NOTE_PAPERS}
          disabled={!board.canEdit}
          onChange={(paper) => writeMeta(props, notePaperPatch(paper))}
        />
      </SettingsRow>
    </>
  );
}

const UNDECIDED = '__undecided__';

function DecisionSettings(props: IdeaNodeBodyProps) {
  const { note, board } = props;
  const options = decisionOptions(note);
  const choice = decisionChoice(note);
  const decidedAt = choice ? decidedAtOf(note) : null;
  const choose = (next: string) => {
    board.checkpoint();
    const value = next === UNDECIDED ? null : next;
    board.setNoteMeta(note.id, { choice: value, decidedAt: value ? Date.now() : null });
    board.updateNote(note.id, { status: value ? 'done' : 'open' });
  };
  return (
    <>
      <SettingsRow label="Options" hint={`One per line, up to ${MAX_OPTIONS}`}>
        <SettingsArea
          label="Decision options"
          value={options.join('\n')}
          disabled={!board.canEdit}
          maxLength={OPTIONS_TEXT_LIMIT}
          placeholder={'Option A\nOption B'}
          rows={4}
          onCommit={(raw) => {
            board.checkpoint();
            writeDecisionOptions(props, raw);
          }}
        />
      </SettingsRow>
      <SettingsRow
        label="Decision"
        hint={decidedAt !== null ? decidedAgo(decidedAt, Date.now()) : 'Not decided yet'}
      >
        <SettingsSelect
          label="Chosen option"
          value={choice && options.includes(choice) ? choice : UNDECIDED}
          options={[
            { value: UNDECIDED, label: 'Undecided' },
            ...options.map((option) => ({ value: option, label: option })),
          ]}
          disabled={!board.canEdit || !options.length}
          onChange={choose}
        />
      </SettingsRow>
      <TextDisplaySettings {...props} />
    </>
  );
}

const TEXT_SIZE = { width: 240, height: 148 };

/**
 * A text kind: the note family's shared shape (in-place Draft editing, the
 * reader for viewers, the plain body as its summary). Each kind brings its
 * body, badge, settings and actions.
 */
function textKind(
  spec: Pick<
    IdeaNodeKindModule,
    'kind' | 'label' | 'icon' | 'Body' | 'Badge' | 'Settings' | 'actions'
  > &
    Partial<Pick<IdeaNodeKindModule, 'size' | 'minSize' | 'summary'>>,
): IdeaNodeKindModule {
  return {
    size: TEXT_SIZE,
    minSize: { width: 140, height: 38 },
    edit: 'inline',
    reader: true,
    summary: (note) => note.body.trim(),
    ...spec,
  };
}

export const IDEA_NODE: IdeaNodeKindModule = textKind({
  kind: 'idea',
  label: 'Idea',
  icon: NotebookPenIcon,
  Body: IdeaBody,
  Badge: IdeaBadge,
  Settings: TextDisplaySettings,
  actions: ideaActions,
});

export const QUESTION_NODE: IdeaNodeKindModule = textKind({
  kind: 'question',
  label: 'Question',
  icon: HelpCircleIcon,
  Body: QuestionBody,
  Badge: QuestionBadge,
  Settings: TextDisplaySettings,
  actions: questionActions,
});

export const DECISION_NODE: IdeaNodeKindModule = textKind({
  kind: 'decision',
  label: 'Decision',
  icon: ScaleIcon,
  size: { width: 260, height: 176 },
  minSize: { width: 160, height: 38 },
  Body: DecisionBody,
  Badge: DecisionBadge,
  Settings: DecisionSettings,
  actions: decisionActions,
  summary: (note) => {
    const options = decisionOptions(note);
    const choice = decisionChoice(note);
    return [
      options.length ? `Options: ${options.join(' / ')}` : '',
      choice ? `Decided: ${choice}` : '',
      note.body.trim(),
    ]
      .filter(Boolean)
      .join('\n');
  },
});
