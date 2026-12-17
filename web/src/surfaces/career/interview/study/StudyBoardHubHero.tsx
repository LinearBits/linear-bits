import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpenText,
  Clock,
  FileText,
  GraduationCap,
  LayoutGrid,
  MessageCircle,
  Radio,
  Sparkles,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { STUDY_BOARD_SIGN_IN_LABEL } from '@/hooks/anonymousHost';
import { CollabSurfaceCapsule } from '@/hooks/useCollabSurface';
import './study-board-hub.css';

const QUICK_SUGGESTIONS = [
  'Dynamic Programming Palace',
  'System Design Scalability',
  'Graph & Tree Loci',
  'Sliding Window Sprint',
];

export function StudyBoardHubHero({
  onCreate,
  signInRequired = false,
  onOpenBoard,
  onOpenTools,
  onOpenResumeStudio,
  onMockFromResume,
  resumeAtsScore,
  liveCount = 0,
  disabled,
}: {
  onCreate: (title: string) => boolean;
  /**
   * A study board is a session row shared with classmates, so a visitor without
   * an account gets one sign-in call to action in place of the title form and
   * the topic suggestions; `onCreate` then opens the sign-in dialog.
   */
  signInRequired?: boolean | undefined;
  /** The one collaboration board: solo, live room, interview — all the same canvas. */
  onOpenBoard: () => void;
  /** Its Session Toolkit (polls, poker, retro, timer…). */
  onOpenTools?: (() => void) | undefined;
  /** Open Resume Studio (`/resume`) to analyze ATS readiness and experience questions. */
  onOpenResumeStudio?: (() => void) | undefined;
  /** Seed an interview prep draft from the learner's saved Resume Studio profile and open the board. */
  onMockFromResume?: (() => void) | undefined;
  /** Optional ATS score badge when the learner has a parsed resume in Resume Studio. */
  resumeAtsScore?: number | null | undefined;
  /** Live rooms on the account. The badge stays off until one is actually live. */
  liveCount?: number | undefined;
  /** Server actions (create, topics, mock). The local board and toolkit stay usable. */
  disabled: boolean;
}) {
  const [title, setTitle] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (onCreate(title.trim() || 'New collaboration board')) setTitle('');
  };

  const handleSuggestion = (suggestion: string) => {
    setTitle(suggestion);
    onCreate(suggestion);
  };

  return (
    <section className="study-hub-hero" aria-labelledby="study-hub-title">
      <div className="study-hub-hero__copy">
        <div className="study-hub-hero__eyebrow-row">
          <span className="study-hub-hero__eyebrow">
            <span /> Realtime Collaboration Hub
          </span>
          {liveCount > 0 ? (
            <span className="study-hub-hero__live-badge">
              <Radio size={11} className="animate-pulse" /> Live Multi-user Sync
            </span>
          ) : null}
        </div>
        {/* The page's h1 is the hub's own ("Collaboration"); this is its lead. */}
        <h2 id="study-hub-title">
          A world-class canvas to <em>think together.</em>
        </h2>
        <p>
          Map complex algorithms with memory palaces, build interactive whiteboard diagrams, run
          structured live technical interviews, and reach agile consensus — all synchronized in real
          time.
        </p>

        {signInRequired ? (
          <div
            className="study-hub-hero__form study-hub-hero__form--sign-in"
            {...tourAnchor(TOUR_ANCHORS.collaborationCreate)}
          >
            <button type="button" onClick={() => onCreate('')} disabled={disabled}>
              {STUDY_BOARD_SIGN_IN_LABEL} <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        ) : (
          <>
            <form
              className="study-hub-hero__form"
              onSubmit={submit}
              {...tourAnchor(TOUR_ANCHORS.collaborationCreate)}
            >
              <label htmlFor="new-study-board-title" className="sr-only">
                Board title
              </label>
              <LayoutGrid size={18} aria-hidden />
              <input
                id="new-study-board-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                placeholder="Name your board (e.g. Dynamic Programming Palace)"
                disabled={disabled}
              />
              <button type="submit" disabled={disabled}>
                Create board <ArrowRight size={16} aria-hidden />
              </button>
            </form>

            <div className="study-hub-hero__suggestions" aria-label="Suggested board topics">
              <span className="study-hub-hero__suggestions-label">Try:</span>
              {QUICK_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="study-hub-hero__suggestion-chip"
                  onClick={() => handleSuggestion(suggestion)}
                  disabled={disabled}
                >
                  <Sparkles size={11} /> {suggestion}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="study-hub-hero__actions" {...tourAnchor(TOUR_ANCHORS.collaborationLaunch)}>
          <CollabSurfaceCapsule variant="toolbar" />
          <button
            type="button"
            className="study-hub-hero__action-btn study-hub-hero__action-btn--ideas"
            onClick={onOpenBoard}
          >
            <LayoutGrid size={14} aria-hidden /> Open collaboration board
          </button>
          {onOpenTools && (
            <button
              type="button"
              className="study-hub-hero__action-btn study-hub-hero__action-btn--poker"
              onClick={onOpenTools}
            >
              <Wrench size={14} aria-hidden /> Session tools
            </button>
          )}
          {onMockFromResume && (
            <button
              type="button"
              className="study-hub-hero__action-btn study-hub-hero__action-btn--poker"
              onClick={onMockFromResume}
              disabled={disabled}
            >
              <GraduationCap size={14} aria-hidden /> Mock from resume
            </button>
          )}
          {onOpenResumeStudio && (
            <button
              type="button"
              className="study-hub-hero__action-btn study-hub-hero__action-btn--poker"
              onClick={onOpenResumeStudio}
            >
              <FileText size={14} aria-hidden /> Resume Studio
              {typeof resumeAtsScore === 'number' ? ` · ATS ${resumeAtsScore}` : ''}
            </button>
          )}
        </div>
      </div>

      <div className="study-hub-hero__art" aria-hidden="true">
        <div className="study-hub-hero__grid" />
        <div className="study-hub-hero__tile study-hub-hero__tile--problem">
          <span>
            <BookOpenText size={14} /> SHARED ALGO SPEC
          </span>
          <strong>Two Sum • Spatial Memory</strong>
          <small>Interactive loci room with synchronized scrub</small>
        </div>
        <div className="study-hub-hero__tile study-hub-hero__tile--memory">
          <span className="study-hub-hero__timer-badge">
            <Clock size={12} /> Stage 2: Technical Deep Dive • 24:18
          </span>
          <strong>Live Interview Runbook</strong>
          <small>Rubric scorecard + Question bank live</small>
        </div>
        <div className="study-hub-hero__tile study-hub-hero__tile--discussion">
          <MessageCircle size={15} />
          <span>“Let’s walk the hash map invariant together”</span>
        </div>
        <div className="study-hub-hero__avatar">
          <UsersRound size={14} /> Realtime Peer Collaboration
        </div>
      </div>
    </section>
  );
}
