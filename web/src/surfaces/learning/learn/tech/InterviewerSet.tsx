import { useMemo, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, BookmarkPlusIcon, CheckIcon, XIcon } from 'lucide-react';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useLiveTechSkills } from '@/content/techSkillsLive';
import { safeSession } from '@/lib/persistence/safeStorage';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { useAccountSave, type AccountSave } from './accountSaveMode';
import { useViewerCopy } from './useViewerCopy';
import {
  flattenInterviewQuestions,
  KIND_LABELS,
  type FlattenedInterviewQuestion,
} from './techInterviewQuestions';
import { PREP_TRACKS } from './prep/prepQuestions';
import {
  draftStore,
  itemFor,
  itemKey,
  SET_LIMIT,
  suggestQuestions,
  type InterviewItem,
} from './interviewerDraft';
import { InterviewerSharing } from './InterviewerSharing';
import './interviewerSet.css';

type InterviewQuestion = { id: string };
const guestKey = 'linear-pad:interviewer:guest-draft';

function useDraftOwner() {
  const account = useAccountSave();
  const identity = useAccountIdentity();
  const owner = account.signedIn ? account.viewerKey : identity;
  return { owner, account };
}

export function AddToInterviewSet({
  skillId,
  question,
}: {
  skillId: string;
  question: InterviewQuestion;
}) {
  const { account, owner } = useDraftOwner();
  const { local, updateLocal } = useViewerCopy(owner, draftStore);
  const selected = local.some((item) => item.questionId === question.id);
  const full = local.length >= SET_LIMIT;
  const open = () => {
    if (!selected && !full) {
      if (!account.signedIn) safeSession.setItem(guestKey, owner);
      updateLocal((items) =>
        items.some((item) => item.questionId === question.id) || items.length >= SET_LIMIT
          ? items
          : [...items, { skillId, questionId: question.id, note: '' }],
      );
    }
    const params = new URLSearchParams({
      mode: 'questions',
      skills: skillId,
      question: question.id,
      interviewer: '1',
    });
    pushAppUrl(`${pagePath('tech')}?${params}`);
  };
  return (
    <button
      className="tech-chip-btn"
      tabIndex={0}
      type="button"
      onClick={open}
      disabled={!account.canAdopt}
    >
      {selected ? <CheckIcon size={14} aria-hidden /> : <BookmarkPlusIcon size={14} aria-hidden />}
      {selected || full ? 'Open interview set' : 'Add to interview set'}
    </button>
  );
}

function Guide({ question }: { question: FlattenedInterviewQuestion }) {
  return (
    <div className="interviewer-guide">
      <p>{question.whyAsked}</p>
      {question.keyPoints.length > 0 && (
        <>
          <h4>Listen for</h4>
          <ul>
            {question.keyPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </>
      )}
      {question.followUps.length > 0 && (
        <>
          <h4>Follow-ups</h4>
          <ul>
            {question.followUps.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </>
      )}
      {question.redFlags.length > 0 && (
        <>
          <h4>Warning signs</h4>
          <ul>
            {question.redFlags.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Model answer</summary>
        <p>{question.deepAnswer || question.conciseAnswer}</p>
      </details>
    </div>
  );
}

export function InterviewerSet({
  skillIds,
  questionId,
}: {
  skillIds: string[];
  questionId?: string | undefined;
}) {
  const { account, owner } = useDraftOwner();
  if (!account.canAdopt || (account.signedIn && !account.sessionReady)) {
    return <p role="status">Waiting for your account…</p>;
  }
  return (
    <Workspace
      key={owner}
      owner={owner}
      account={account}
      skillIds={skillIds}
      questionId={questionId}
    />
  );
}

function Workspace({
  owner,
  account,
  skillIds,
  questionId,
}: {
  owner: string;
  account: AccountSave;
  skillIds: string[];
  questionId?: string | undefined;
}) {
  const payload = useLiveTechSkills();
  const questions = useMemo(() => flattenInterviewQuestions(payload.skills), [payload.skills]);
  const lookup = useMemo(
    () => new Map(questions.map((question) => [itemKey(itemFor(question)), question])),
    [questions],
  );
  const { local: draft, updateLocal: save } = useViewerCopy(owner, draftStore);
  const [guestDraft, setGuestDraft] = useState(() => {
    const guest = safeSession.getItem(guestKey);
    if (!account.signedIn || !guest || (guest !== 'anon' && !guest.startsWith('guest:'))) return [];
    return draftStore.read(guest);
  });
  const updateLocal = (update: (items: InterviewItem[]) => InterviewItem[]) => {
    if (!account.signedIn) safeSession.setItem(guestKey, owner);
    save(update);
  };
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [skill, setSkill] = useState('');
  const [role, setRole] = useState('');
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [limit, setLimit] = useState(12);
  const [sharing, setSharing] = useState(false);
  const [links, setLinks] = useState(false);

  const selected = new Set(draft.map((item) => item.questionId));
  const initial =
    questionId &&
    questions.find(
      (question) =>
        question.id === questionId && (!skillIds.length || skillIds.includes(question.skill.id)),
    );
  const active = activeKey
    ? lookup.get(activeKey)
    : initial || (draft[0] && lookup.get(itemKey(draft[0])));
  const current = active && draft.find((item) => itemKey(item) === itemKey(itemFor(active)));
  const roleSkills = PREP_TRACKS.find((track) => track.id === role)?.topicIds;
  const scope = useMemo(
    () => roleSkills ?? (skill ? [skill] : skillIds),
    [roleSkills, skill, skillIds],
  );
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return questions.filter(
      (question) =>
        (!scope.length || scope.includes(question.skill.id)) &&
        (!search || `${question.skill.name} ${question.question}`.toLowerCase().includes(search)),
    );
  }, [questions, query, scope]);
  const suggestions = scope.length ? suggestQuestions(filtered, scope, draft) : [];
  const ordered = draft.flatMap((item) => lookup.get(itemKey(item)) ?? []);
  const previewReady = draft.length > 0 && ordered.length === draft.length;

  const choose = (question: FlattenedInterviewQuestion) => {
    setActiveKey(itemKey(itemFor(question)));
    setSharing(false);
    setLinks(false);
    setNotice('');
  };
  const add = (question: FlattenedInterviewQuestion) => {
    const entry = itemFor(question);
    updateLocal((items) => {
      if (items.some((item) => item.questionId === entry.questionId)) return items;
      if (replacement) return items.map((item) => (itemKey(item) === replacement ? entry : item));
      return items.length >= SET_LIMIT ? items : [...items, entry];
    });
    setReplacement(null);
    choose(question);
  };
  const move = (key: string, offset: number) => {
    updateLocal((items) => {
      const index = items.findIndex((item) => itemKey(item) === key);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= items.length) return items;
      const copy = [...items];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item!);
      return copy;
    });
    setSharing(false);
  };
  const remove = async (item: InterviewItem) => {
    if (
      item.note &&
      !(await requestConfirm({
        title: 'Remove question?',
        body: 'This also removes its private notes from your draft.',
        confirmLabel: 'Remove question',
        tone: 'danger',
      }))
    )
      return;
    updateLocal((items) => items.filter((row) => itemKey(row) !== itemKey(item)));
    setReplacement(null);
    setSharing(false);
  };
  const selectRole = (value: string) => {
    setRole(value);
    setSkill('');
    setLimit(12);
  };
  const selectSkill = (value: string) => {
    setSkill(value);
    setRole('');
    setLimit(12);
  };
  const reset = async () => {
    if (
      await requestConfirm({
        title: 'Start an empty set?',
        body: 'Clear this draft and its private notes. Existing links stay active.',
        confirmLabel: 'Clear draft',
        tone: 'danger',
      })
    ) {
      updateLocal(() => []);
      setActiveKey(null);
      setReplacement(null);
      setSharing(false);
      setNotice('');
    }
  };

  return (
    <section className="interviewer-set" aria-label="Interviewer workspace">
      <header className="interviewer-actions">
        <h2>
          Interview set{' '}
          <span>
            {draft.length} / {SET_LIMIT}
          </span>
        </h2>
        <button
          tabIndex={!draft.length || !account.canAdopt ? -1 : 0}
          type="button"
          className="tech-chip-btn"
          disabled={!draft.length || !account.canAdopt}
          onClick={() => void reset()}
        >
          Start empty
        </button>
        <button
          tabIndex={!account.sessionReady ? -1 : 0}
          type="button"
          className="tech-chip-btn"
          aria-pressed={links}
          disabled={!account.sessionReady}
          onClick={() => {
            setLinks(!links);
            setSharing(false);
          }}
        >
          Shared links
        </button>
        <button
          tabIndex={!previewReady || !account.canAdopt ? -1 : 0}
          type="button"
          className="tech-primary-btn"
          disabled={!previewReady || !account.canAdopt}
          onClick={() => {
            setSharing(!sharing);
            setLinks(false);
          }}
        >
          {sharing ? 'Edit set' : 'Preview & share'}
        </button>
      </header>
      {!!guestDraft.length && !draft.length && (
        <div className="interviewer-actions">
          <span>Continue the guest draft from this tab?</span>
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => {
              updateLocal((items) => (items.length ? items : guestDraft));
              setGuestDraft([]);
              safeSession.removeItem(guestKey);
            }}
          >
            Restore draft
          </button>
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => {
              setGuestDraft([]);
              safeSession.removeItem(guestKey);
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      {links || sharing ? (
        <InterviewerSharing
          key={account.viewerScope}
          account={account}
          questions={ordered}
          showLinks={links}
        />
      ) : (
        <div className="interviewer-workspace">
          <section className="interviewer-list" aria-label="Selected questions">
            <h3>Question order</h3>
            {!draft.length && (
              <p>Choose a role or skill for suggestions, or add questions one at a time.</p>
            )}
            <ol>
              {draft.map((item, index) => {
                const key = itemKey(item);
                const question = lookup.get(key);
                return (
                  <li key={key} className={item === current ? 'is-current' : ''}>
                    <button
                      tabIndex={!question ? -1 : 0}
                      type="button"
                      className="interviewer-prompt"
                      disabled={!question}
                      aria-pressed={item === current}
                      onClick={() => question && choose(question)}
                    >
                      <span>
                        {index + 1}. {question?.skill.name ?? item.skillId}
                      </span>
                      {question?.question ?? 'Question unavailable. Remove or replace it to share.'}
                    </button>
                    <div className="interviewer-actions">
                      <button
                        tabIndex={!index ? -1 : 0}
                        type="button"
                        aria-label={`Move question ${index + 1} up`}
                        disabled={!index}
                        onClick={() => move(key, -1)}
                      >
                        <ArrowUpIcon size={15} />
                      </button>
                      <button
                        tabIndex={index === draft.length - 1 ? -1 : 0}
                        type="button"
                        aria-label={`Move question ${index + 1} down`}
                        disabled={index === draft.length - 1}
                        onClick={() => move(key, 1)}
                      >
                        <ArrowDownIcon size={15} />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={replacement === key}
                        onClick={() => setReplacement(replacement === key ? null : key)}
                      >
                        Replace
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label={`Remove question ${index + 1}`}
                        onClick={() => void remove(item)}
                      >
                        <XIcon size={15} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
          <section className="interviewer-list" aria-label="Find questions">
            <h3>Find questions</h3>
            <select
              aria-label="Role"
              value={role}
              onChange={(event) => selectRole(event.target.value)}
            >
              <option value="">Any role</option>
              {PREP_TRACKS.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Skill"
              value={skill}
              onChange={(event) => selectSkill(event.target.value)}
            >
              <option value="">{skillIds.length ? 'Selected skills' : 'All skills'}</option>
              {payload.skills.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
            <input
              type="search"
              placeholder="Search questions"
              aria-label="Search questions"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(12);
              }}
            />
            {!!scope.length && (
              <button
                tabIndex={!suggestions.length || !!replacement ? -1 : 0}
                type="button"
                className="tech-chip-btn"
                disabled={!suggestions.length || !!replacement}
                onClick={() => {
                  updateLocal((items) => [...items, ...suggestQuestions(filtered, scope, items)]);
                  setActiveKey(itemKey(suggestions[0]!));
                  setNotice(`Added ${suggestions.length} suggested questions.`);
                }}
              >
                Suggest questions
              </button>
            )}
            {replacement && (
              <p role="status">
                Choose a replacement for question{' '}
                {draft.findIndex((item) => itemKey(item) === replacement) + 1}.
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            {!filtered.length && <p>No matching questions. Try another skill.</p>}
            {filtered.slice(0, limit).map((question) => (
              <button
                tabIndex={0}
                type="button"
                key={itemKey(itemFor(question))}
                className="interviewer-prompt"
                aria-pressed={active === question}
                onClick={() => choose(question)}
              >
                <span>
                  {question.skill.name} · {KIND_LABELS[question.kind] ?? question.kind}
                  {selected.has(question.id) ? ' · In set' : ''}
                </span>
                {question.question}
              </button>
            ))}
            {filtered.length > limit && (
              <button
                tabIndex={0}
                type="button"
                className="tech-chip-btn"
                onClick={() => setLimit(limit + 12)}
              >
                Show more
              </button>
            )}
          </section>
          <section className="interviewer-guide-panel" aria-label="Private interviewer guide">
            <h3>Private interviewer guide</h3>
            {active ? (
              <>
                <h4>
                  {active.skill.name} · {active.difficulty}
                </h4>
                <p className="interviewer-question">{active.question}</p>
                {!current ? (
                  <button
                    tabIndex={draft.length >= SET_LIMIT && !replacement ? -1 : 0}
                    type="button"
                    className="tech-primary-btn"
                    disabled={draft.length >= SET_LIMIT && !replacement}
                    onClick={() => add(active)}
                  >
                    {replacement ? 'Replace question' : 'Add question'}
                  </button>
                ) : (
                  <label>
                    Private notes · saved on this device
                    <textarea
                      maxLength={4000}
                      rows={3}
                      value={current.note}
                      placeholder="What should you ask about?"
                      onChange={(event) => {
                        const note = event.target.value;
                        updateLocal((items) =>
                          items.map((item) =>
                            itemKey(item) === itemKey(current) ? { ...item, note } : item,
                          ),
                        );
                      }}
                    />
                  </label>
                )}
                <Guide question={active} />
              </>
            ) : (
              <p>Select a question to see key points and follow-ups.</p>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
