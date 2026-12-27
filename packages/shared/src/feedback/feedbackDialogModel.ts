import {
  BugIcon,
  HelpCircleIcon,
  HeartIcon,
  LightbulbIcon,
  ReceiptIcon,
  SparklesIcon,
  type LucideIcon,
} from 'lucide-react';
import { createDraftStore } from './feedbackDraft';
import { feedbackTargetKey } from './feedbackTarget';
import type { FeedbackKind, FeedbackSeverity, FeedbackTarget } from './types';

export const MAX_MESSAGE = 8000;
/** Mirrors maxReplyLen in internal/feedback/replies.go — the server truncates
 * silently above it, so a smaller client cap would drop words for no reason. */
export const MAX_REPLY = 8000;
const DRAFT_KEY = 'linear-pad:feedback-draft';

/** Below this the counter is noise; a reporter writing three lines does not need a budget. */
export const COUNTER_VISIBLE_AT = Math.round(MAX_MESSAGE * 0.6);

export type KindOption = {
  readonly id: FeedbackKind;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly tone: string;
  readonly placeholder: string;
};

/**
 * The six kinds a person actually has in mind when they reach for a feedback
 * button. "Other" exists in the data model but is not offered here — asking
 * someone to self-classify into a nothing-bucket produces worse reports than
 * letting them pick the closest real one.
 */
export const KIND_OPTIONS: readonly KindOption[] = [
  {
    id: 'bug',
    label: 'Bug',
    icon: BugIcon,
    tone: '#f87171',
    placeholder:
      'What did you do, what did you expect, and what happened instead?\n\nSteps help enormously — even rough ones.',
  },
  {
    id: 'idea',
    label: 'Idea',
    icon: LightbulbIcon,
    tone: '#fbbf24',
    placeholder: "What would you like to be able to do that you can't today?",
  },
  {
    id: 'improvement',
    label: 'Improvement',
    icon: SparklesIcon,
    tone: '#38bdf8',
    placeholder: 'What works, but works badly? Tell us where it slows you down.',
  },
  {
    id: 'praise',
    label: 'Praise',
    icon: HeartIcon,
    tone: '#f472b6',
    placeholder: 'What clicked for you? Knowing what to keep is as useful as knowing what to fix.',
  },
  {
    id: 'question',
    label: 'Question',
    icon: HelpCircleIcon,
    tone: '#a78bfa',
    placeholder: 'What are you trying to figure out?',
  },
  {
    // Money is waiting on this one, so it is routed at high priority and
    // labelled as a request, not an opinion.
    id: 'refund',
    label: 'Refund',
    icon: ReceiptIcon,
    tone: '#34d399',
    placeholder:
      'Which charge would you like refunded, and why? The date or the amount is enough to find it.',
  },
];

export type Draft = {
  kind: FeedbackKind;
  severity: FeedbackSeverity | '';
  subject: string;
  message: string;
  rating: number;
  contactEmail: string;
  allowContact: boolean;
  /** Which target the words were written about (`type:id`, '' for none). */
  targetKey: string;
};

export const EMPTY_DRAFT: Draft = {
  kind: 'bug',
  severity: '',
  subject: '',
  message: '',
  rating: 0,
  contactEmail: '',
  allowContact: false,
  targetKey: '',
};

/**
 * The words survive a close; the address and the consent flag never do. A draft
 * restored on a shared machine must not carry someone else's contact details.
 */
export const draftStore = createDraftStore<Draft>(DRAFT_KEY, EMPTY_DRAFT, [
  'kind',
  'severity',
  'subject',
  'message',
  'targetKey',
]);

/**
 * The saved draft, but only when it was written about the same thing this
 * opening is about. Words about one lesson must not reappear under another
 * lesson's chip — or under no chip at all, filed as general feedback.
 */
export function seedDraft(
  target: FeedbackTarget | undefined,
  initialKind: FeedbackKind | undefined,
  initialMessage: string | undefined,
): Draft {
  const targetKey = feedbackTargetKey(target);
  const stored = draftStore.read();
  const base =
    stored.targetKey === targetKey && (!initialKind || stored.kind === initialKind)
      ? stored
      : { ...EMPTY_DRAFT, targetKey };
  return {
    ...base,
    ...(initialKind ? { kind: initialKind } : {}),
    ...(initialMessage ? { message: initialMessage } : {}),
  };
}

/** Which half of their history a reporter is looking at. */
export type HistoryScope = 'open' | 'closed' | 'all';

/**
 * `all` leads and is the default: someone opening their history has usually come
 * back to see what we did about a report, and the answer to that lives on a
 * closed one. Narrowing to the open half is the deliberate act, not the
 * starting position.
 */
export const HISTORY_SCOPES: readonly { value: HistoryScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
];
