/** Live polls — composer for the facilitator, big tappable options for everyone, live bars. */
import { useId, useMemo, useRef, useState } from 'react';
import {
  BarChart3Icon,
  BookmarkPlusIcon,
  CheckIcon,
  ClipboardCopyIcon,
  LayoutTemplateIcon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  UnlockIcon,
  VoteIcon,
  XIcon,
} from 'lucide-react';
import { isStringArray, newId } from '../shared';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { forgetEcho, recallEcho, rememberEcho, useEchoVersion } from '../privateEcho';
import { useToolkitTool } from '../toolkitStore';
import { Btn, ConfirmBtn, EmptyState, RoomStrip, ToolHeader } from '../ui';
import { ToBoardButton } from '../ToBoardButton';
import { pollResultCard } from '../toolkitResults';
import {
  POLLS_TOOL,
  POLL_TEMPLATES,
  pollsToMarkdown,
  tallyPoll,
  type Poll,
  type PollKind,
} from './pollsLogic';
import { isImeComposing } from '@/lib/utils/keyboard';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { useToast } from '@linearbits/shared/ui/toast';
import { lazyTemplates } from '../../templates/lazyTemplates';
import type { TemplatesMode } from '../../templates/RowTemplates';
import type { PollPayload } from './pollLibrary';

const PollTemplateDialog = lazyTemplates(() =>
  import('./PollTemplateDialog').then((module) => module.PollTemplateDialog),
);

const MAX_QUESTION_LEN = 180;
// Matches the reducer's cap, so nothing typed is silently cut.
const MAX_OPTION_LEN = 60;

/** The ones reached for in the middle of a meeting; the rest are a click away. */
const PINNED_POLLS = POLL_TEMPLATES.filter(
  (template, index) => POLL_TEMPLATES.findIndex((other) => other.kind === template.kind) === index,
);

function PollComposer({
  onCreate,
}: {
  onCreate: (poll: {
    kind: PollKind;
    question: string;
    options: string[];
    multi: boolean;
    anonymous: boolean;
  }) => void;
}) {
  // Two poll cards on one board must not share a label target.
  const questionId = useId();
  const [kind, setKind] = useState<PollKind>('yesno');
  const [question, setQuestion] = useState(POLL_TEMPLATES[0]!.question);
  const [options, setOptions] = useState<string[]>(POLL_TEMPLATES[0]!.options);
  const [multi, setMulti] = useState(false);
  const [anonymous, setAnonymous] = useState(false);

  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const { push } = useToast();
  /** What was filled in from a template, to tell it apart from what was typed. */
  const filled = useRef({
    question: POLL_TEMPLATES[0]!.question,
    options: POLL_TEMPLATES[0]!.options,
  });

  const fill = (next: PollPayload) => {
    setKind(next.kind);
    setQuestion(next.question);
    setOptions([...next.options]);
    setMulti(next.multi);
    setAnonymous(next.anonymous);
  };
  const start = (next: PollPayload) => {
    const before: PollPayload = { kind, question, options, multi, anonymous };
    const typed =
      (question.trim() !== '' && question !== filled.current.question) ||
      options.some((option) => option.trim() && !filled.current.options.includes(option));
    filled.current = { question: next.question, options: next.options };
    fill(next);
    if (typed) {
      push('Replaced the poll you were writing', 'info', {
        label: 'Undo',
        onClick: () => fill(before),
      });
    }
  };

  const valid =
    question.trim().length > 0 &&
    question.length <= MAX_QUESTION_LEN &&
    options.filter((item) => item.trim()).length >= 2;

  const submit = () => {
    if (!valid) return;
    onCreate({
      kind,
      question: question.trim().slice(0, MAX_QUESTION_LEN),
      options: options
        .map((o) => o.trim().slice(0, MAX_OPTION_LEN))
        .filter((item) => item.length > 0),
      multi,
      anonymous,
    });
    if (kind === 'custom') {
      setQuestion('');
      setOptions(['', '']);
    }
  };

  return (
    <div className="tk-card">
      <div className="tk-card-head">
        <h4>New poll</h4>
        <span className="tk-row" style={{ gap: 4 }}>
          <Btn size="sm" variant="ghost" onClick={() => setBrowsing('browse')}>
            <LayoutTemplateIcon size={13} aria-hidden /> More templates
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            disabled={!valid}
            title={valid ? undefined : 'Write a question and two options first'}
            onClick={() => setBrowsing('save')}
          >
            <BookmarkPlusIcon size={13} aria-hidden /> Save as template
          </Btn>
        </span>
      </div>
      <PollTemplateDialog
        mode={browsing}
        current={{ kind, question, options, multi, anonymous }}
        onUse={start}
        onClose={() => setBrowsing(null)}
      />
      <div className="tk-pills" role="radiogroup" aria-label="Poll template">
        {PINNED_POLLS.map((template) => (
          <button
            tabIndex={0}
            key={template.id}
            type="button"
            role="radio"
            aria-checked={kind === template.kind}
            className={`tk-pill ${kind === template.kind ? 'is-active' : ''}`}
            onClick={() =>
              start({
                kind: template.kind,
                question: template.question,
                options: template.options,
                multi: !!template.multi,
                anonymous: template.anonymous ?? anonymous,
              })
            }
          >
            {template.label}
          </button>
        ))}
      </div>
      <div className="tk-field">
        <div className="flex items-center justify-between">
          <label htmlFor={questionId}>Question</label>
          <span className="text-xs text-ink3 tabular-nums">
            {question.length}/{MAX_QUESTION_LEN}
          </span>
        </div>
        <input
          id={questionId}
          className="tk-input"
          value={question}
          maxLength={MAX_QUESTION_LEN}
          placeholder="Should we move the release to Thursday?"
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeComposing(event)) submit();
          }}
        />
      </div>
      <div className="tk-field">
        <span className="tk-label">Options</span>
        <div className="tk-poll-option-editor">
          {options.map((option, index) => (
            <div key={index} className="tk-poll-option-editor__row">
              <input
                className="tk-input is-sm"
                aria-label={`Option ${index + 1}`}
                placeholder={index === 0 ? 'Yes, move it' : 'No, keep the date'}
                value={option}
                maxLength={MAX_OPTION_LEN}
                onChange={(event) =>
                  setOptions((current) =>
                    current.map((item, i) => (i === index ? event.target.value : item)),
                  )
                }
              />
              <Btn
                size="sm"
                className="is-icon"
                aria-label={`Remove option ${index + 1}`}
                disabled={options.length <= 2}
                onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}
              >
                <XIcon size={13} />
              </Btn>
            </div>
          ))}
          <Btn
            size="sm"
            variant="ghost"
            disabled={options.length >= 10}
            onClick={() => setOptions((current) => [...current, ''])}
          >
            <PlusIcon size={13} /> Add option
          </Btn>
        </div>
      </div>
      <div className="tk-row is-between">
        <span className="tk-row">
          <label className="tk-checkbox">
            <input
              type="checkbox"
              checked={multi}
              onChange={(event) => setMulti(event.target.checked)}
            />{' '}
            Multiple choice
          </label>
          <label className="tk-checkbox">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(event) => setAnonymous(event.target.checked)}
            />{' '}
            Anonymous
          </label>
        </span>
        <Btn variant="primary" disabled={!valid} onClick={submit}>
          <VoteIcon size={14} /> Launch poll
        </Btn>
      </div>
    </div>
  );
}

function PollCard({
  poll,
  selfId,
  isHost,
  totalPeople,
  onVote,
  onRetract,
  onClose,
  onReopen,
  onRemove,
}: {
  poll: Poll;
  selfId: string;
  isHost: boolean;
  totalPeople: number;
  onVote: (optionIds: string[]) => void;
  onRetract: () => void;
  onClose: () => void;
  onReopen: () => void;
  onRemove: () => void;
}) {
  const { rows, voterCount, leader } = tallyPoll(poll);
  // An anonymous poll reaches guests without voter ids: a guest reads its own
  // pick back from what it sent.
  const runtime = useAppRuntime();
  useEchoVersion(runtime);
  const echoKey = `poll:${poll.id}`;
  const mine =
    poll.votes[selfId] ??
    (poll.anonymous ? (recallEcho(echoKey, isStringArray, runtime) ?? []) : []);
  const vote = (optionIds: string[]) => {
    if (poll.anonymous) rememberEcho(echoKey, optionIds, runtime);
    onVote(optionIds);
  };
  const retract = () => {
    forgetEcho(echoKey, runtime);
    onRetract();
  };
  const open = poll.status === 'open';

  const toggle = (optionId: string) => {
    if (!open) return;
    if (poll.multi) {
      const next = mine.includes(optionId)
        ? mine.filter((id) => id !== optionId)
        : [...mine, optionId];
      if (next.length === 0) retract();
      else vote(next);
    } else if (mine[0] === optionId) {
      retract();
    } else {
      vote([optionId]);
    }
  };

  return (
    <section className="tk-card" aria-label={poll.question}>
      <div className="tk-card-head">
        <div className="tk-stack" style={{ gap: 2 }}>
          <span className="tk-row" style={{ gap: 6 }}>
            {open ? (
              <span className="tk-live-dot" aria-hidden />
            ) : (
              <LockIcon size={12} aria-hidden />
            )}
            <span className="tk-label">
              {open ? 'Open' : 'Closed'} · {voterCount} of {totalPeople} voted
              {poll.anonymous ? ' · anonymous' : ''}
              {poll.multi ? ' · multiple choice' : ''}
            </span>
          </span>
          <h4 style={{ fontSize: 17 }}>{poll.question}</h4>
        </div>
        <span className="tk-row">
          <ToBoardButton
            label="Add this poll’s results to the board"
            notes={() => [pollResultCard(poll)]}
            disabled={voterCount === 0}
          />
          {isHost ? (
            <>
              {open ? (
                <Btn size="sm" onClick={onClose}>
                  <LockIcon size={13} /> Close
                </Btn>
              ) : poll.carried ? null : (
                <Btn size="sm" onClick={onReopen}>
                  <UnlockIcon size={13} /> Reopen
                </Btn>
              )}
              <ConfirmBtn
                size="sm"
                aria-label="Remove poll"
                confirmLabel="Remove?"
                onConfirm={onRemove}
              >
                <Trash2Icon size={13} />
              </ConfirmBtn>
            </>
          ) : null}
        </span>
      </div>
      <div
        className="tk-poll-options"
        role={poll.multi ? 'group' : 'radiogroup'}
        aria-label="Poll options"
      >
        {rows.map((row) => {
          const chosen = mine.includes(row.option.id);
          return (
            <button
              tabIndex={!open ? -1 : 0}
              key={row.option.id}
              type="button"
              role={poll.multi ? 'checkbox' : 'radio'}
              aria-checked={chosen}
              className={`tk-poll-option transition-all active:scale-[0.99] ${chosen ? 'is-mine' : ''} ${leader?.id === row.option.id ? 'is-leader ring-1 ring-accent/30' : ''}`}
              onClick={() => toggle(row.option.id)}
              disabled={!open}
            >
              <span className="tk-poll-option__top">
                <span className="tk-poll-option__label">
                  {chosen ? (
                    <CheckIcon
                      size={14}
                      aria-hidden
                      style={{ verticalAlign: '-2px', marginRight: 4 }}
                    />
                  ) : null}
                  {row.option.label}
                </span>
                <span className="tk-poll-option__count">
                  {row.count} · {row.pct}%
                </span>
              </span>
              <span className="tk-bar" aria-hidden>
                <span
                  className="tk-bar__fill transition-[width] duration-300 ease-out"
                  style={{ width: `${row.pct}%` }}
                />
              </span>
              {!poll.anonymous && row.voters.length > 0 ? (
                <span className="tk-poll-option__voters">{row.voters.join(' · ')}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {open && mine.length > 0 ? (
        <span className="tk-row">
          <Btn size="sm" variant="ghost" onClick={retract}>
            Retract my vote
          </Btn>
        </span>
      ) : null}
      {poll.carried ? (
        <p className="tk-note" role="status">
          Closed when the host changed: anonymous votes cannot be matched to voters again, so this
          count is final. Start a new poll to vote again.
        </p>
      ) : null}
    </section>
  );
}

export function LivePolls() {
  const { state, dispatch, room } = useToolkitTool(POLLS_TOOL);
  const { copied, copy } = useCopyFeedback(2000);
  const active = useMemo(
    () => state.polls.find((poll) => poll.id === state.activeId) ?? state.polls[0] ?? null,
    [state.polls, state.activeId],
  );
  const history = state.polls.filter((poll) => poll.id !== active?.id);

  const exportAll = async () => {
    await copy(pollsToMarkdown(state));
  };

  return (
    <div className="tk-tool" role="region" aria-label="Live polls">
      <ToolHeader
        icon={BarChart3Icon}
        badge="Live polls"
        title="Quick decisions, live results"
        blurb="Yes/no checks, fist-of-five confidence, hire calls or anything custom. Everyone taps, results fold in real time."
        actions={
          // Nothing to copy or clear before the first poll.
          state.polls.length === 0 ? undefined : (
            <>
              <Btn onClick={() => void exportAll()}>
                {copied ? <CheckIcon size={14} /> : <ClipboardCopyIcon size={14} />}{' '}
                {copied ? 'Copied' : 'Copy results'}
              </Btn>
              {room.isHost ? (
                <ConfirmBtn
                  confirmLabel="Clear every poll?"
                  onConfirm={() => dispatch({ type: 'clearAll' })}
                >
                  <Trash2Icon size={14} /> Clear all
                </ConfirmBtn>
              ) : null}
            </>
          )
        }
      />
      <RoomStrip
        room={room}
        hint="Solo — polls still work for a dry run; go live and your team votes with you."
      />

      <div className={`tk-columns ${room.isHost ? 'is-wide-aside' : ''}`}>
        <div className="tk-stack">
          {active ? (
            <PollCard
              poll={active}
              selfId={room.selfId}
              isHost={room.isHost}
              totalPeople={Math.max(room.peers.length, Object.keys(active.votes).length)}
              onVote={(optionIds) => dispatch({ type: 'vote', pollId: active.id, optionIds })}
              onRetract={() => dispatch({ type: 'retract', pollId: active.id })}
              onClose={() => dispatch({ type: 'close', pollId: active.id })}
              onReopen={() => dispatch({ type: 'reopen', pollId: active.id })}
              onRemove={() => dispatch({ type: 'remove', pollId: active.id })}
            />
          ) : room.isHost ? null : (
            // The facilitator's composer is the empty state on their side.
            <EmptyState>Waiting for the facilitator to launch a poll.</EmptyState>
          )}
          {history.length > 0 ? (
            <div className="tk-card is-soft">
              <h4>Earlier polls</h4>
              <div className="tk-poll-history">
                {history.map((poll) => {
                  const { leader, voterCount } = tallyPoll(poll);
                  return (
                    <button
                      tabIndex={!room.isHost ? -1 : 0}
                      key={poll.id}
                      type="button"
                      className="tk-poll-history__item"
                      onClick={() =>
                        room.isHost && dispatch({ type: 'setActive', pollId: poll.id })
                      }
                      disabled={!room.isHost}
                    >
                      {poll.status === 'open' ? (
                        <span className="tk-live-dot" aria-hidden />
                      ) : (
                        <LockIcon size={12} aria-hidden />
                      )}
                      <span className="tk-poll-history__question">{poll.question}</span>
                      <span className="tk-poll-option__count">
                        {leader ? `${leader.label} · ` : ''}
                        {voterCount} voted
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
        {room.isHost ? (
          <div className="tk-sticky">
            <PollComposer onCreate={(poll) => dispatch({ type: 'create', id: newId(), ...poll })} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
