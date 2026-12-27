import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraIcon, Loader2Icon, SendIcon, StarIcon } from 'lucide-react';
import { feedbackScreenshotUrl, replyToMyFeedback } from './feedbackApi';
import { MAX_REPLY } from './feedbackDialogModel';
import { feedbackTargetLabel } from './feedbackTarget';
import {
  feedbackKindLabel,
  feedbackStatusLabel,
  isFeedbackOpen,
  type FeedbackRecord,
  type FeedbackReply,
} from './types';

/**
 * The 1–5 satisfaction score. Buttons rather than a range input: the value is
 * five discrete opinions, and a slider invites a precision nobody has about how
 * much they liked something.
 */
export function RatingField({
  labelId,
  value,
  onChange,
}: {
  labelId: string;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="lb-fb-field" data-stacked="true">
      <span className="lb-fb-label" id={labelId}>
        How is it going? (optional)
      </span>
      <div className="lb-fb-rating" role="group" aria-labelledby={labelId}>
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            tabIndex={0}
            key={score}
            type="button"
            className="lb-fb-rating__star"
            // Re-pressing the current score clears it: a rating you cannot take
            // back is a rating people stop giving.
            aria-pressed={value >= score}
            aria-label={`${score} out of 5`}
            onClick={() => onChange(value === score ? 0 : score)}
          >
            <StarIcon
              size={16}
              aria-hidden="true"
              fill={value >= score ? 'currentColor' : 'none'}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * One report in the reporter's own history, with the conversation attached.
 *
 * The reply endpoint has existed since the support-thread migration and no
 * reporter-facing surface ever called it: an operator could answer a ticket and
 * the person who filed it could only read the answer in an email, with no way
 * back except starting a second report. This is the way back.
 */
export function HistoryRow({
  item,
  expanded,
  onToggle,
  onReplied,
}: {
  item: FeedbackRecord;
  expanded: boolean;
  onToggle: () => void;
  onReplied: (reply: FeedbackReply) => void;
}) {
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const sendingReplyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const replies = item.replies ?? [];
  const count = item.replyCount ?? replies.length;
  const answered = item.lastReplyRole === 'operator';

  const send = useCallback(async () => {
    const body = reply.trim();
    if (!body || sending || sendingReplyRef.current) return;
    sendingReplyRef.current = true;
    setSending(true);
    setError('');
    try {
      const res = await replyToMyFeedback(item.id, body);
      if (!mountedRef.current) return;
      if (!res.ok) {
        setError(res.error || 'Could not send that reply.');
        return;
      }
      setReply('');
      onReplied(res.data);
    } finally {
      sendingReplyRef.current = false;
      if (mountedRef.current) {
        setSending(false);
      }
    }
  }, [item.id, onReplied, reply, sending]);

  return (
    <li className="lb-fb-history__row" data-expanded={expanded ? 'true' : undefined}>
      <div className="lb-fb-history__head">
        <span className="lb-fb-history__kind">{feedbackKindLabel(item.kind)}</span>
        <span className="lb-fb-history__status" data-open={isFeedbackOpen(item.status)}>
          {feedbackStatusLabel(item.status)}
        </span>
        {answered ? <span className="lb-fb-history__flag">Replied</span> : null}
        <span className="lb-fb-history__ref">{item.reference}</span>
      </div>
      <p className="lb-fb-history__subject">{item.subject || item.message}</p>
      {item.targetId ? (
        <p className="lb-fb-history__about">
          About {feedbackTargetLabel({ id: item.targetId, label: item.targetLabel ?? '' })}
        </p>
      ) : null}
      {/* The one place an operator's resolution reaches the person who reported it. */}
      {item.resolution ? <p className="lb-fb-history__resolution">{item.resolution}</p> : null}

      <div className="lb-fb-history__actions">
        <button
          tabIndex={0}
          type="button"
          className="lb-fb-link"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {expanded ? 'Hide conversation' : count > 0 ? `Conversation (${count})` : 'Add a note'}
        </button>
        {item.hasScreenshot ? (
          <a
            className="lb-fb-link"
            href={feedbackScreenshotUrl(item.id)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <CameraIcon size={12} aria-hidden="true" /> Your screenshot
          </a>
        ) : null}
      </div>

      {expanded ? (
        <div className="lb-fb-thread">
          {replies.length === 0 ? (
            <p className="lb-fb-muted lb-fb-muted--tight">
              No replies yet. Anything you add here reaches the same people.
            </p>
          ) : (
            replies.map((entry) => (
              <div
                key={entry.id}
                className="lb-fb-thread__msg"
                data-role={entry.authorRole === 'operator' ? 'operator' : 'reporter'}
              >
                <span className="lb-fb-thread__who">
                  {entry.authorRole === 'operator' ? entry.authorName || 'LinearBits' : 'You'}
                </span>
                <p>{entry.body}</p>
              </div>
            ))
          )}
          <div className="lb-fb-thread__compose">
            <label className="lb-fb-sr" htmlFor={`${item.id}-reply`}>
              Reply to {item.reference}
            </label>
            <textarea
              id={`${item.id}-reply`}
              className="lb-fb-input lb-fb-input--sm"
              rows={2}
              maxLength={MAX_REPLY}
              value={reply}
              placeholder="Add anything that would help…"
              onChange={(event) => setReply(event.target.value)}
            />
            <button
              tabIndex={0}
              type="button"
              className="lb-fb-btn lb-fb-btn--primary lb-fb-btn--sm"
              disabled={sending || reply.trim().length === 0}
              onClick={() => void send()}
            >
              {sending ? (
                <Loader2Icon size={13} className="lb-fb-spin" aria-hidden="true" />
              ) : (
                <SendIcon size={13} aria-hidden="true" />
              )}
              Send
            </button>
          </div>
          {error ? (
            <p className="lb-fb-muted lb-fb-muted--tight lb-fb-muted--warn" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
