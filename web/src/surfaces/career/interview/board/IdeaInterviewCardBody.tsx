/**
 * Interview node kind: one interview tool (setup, plan, launch, questions,
 * notes, scorecard, coverage, recap…) as a board card. `meta.panel` picks the
 * tool; the body is the tool's own panel, so it reads and saves the same
 * interview session the transport bar runs. The tools are the interviewer's:
 * guests in a live room see a closed placeholder, never the private notes or
 * scores. The body is a live form, so presses inside it never drag the card —
 * move it by its header.
 */
import { Suspense, useState } from 'react';
import { ArrowUpRightIcon, EyeIcon, EyeOffIcon, MessagesSquareIcon } from 'lucide-react';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { IdeaNote } from './ideaBoardDocument';
import { useConsoleConfig } from '../console/consoleConfig';
import { useBoardViewer } from './ideaBoardViewer';
import { IdeaInterviewPanel } from './ideaInterviewPanelLoader';
import {
  INTERVIEW_PANEL_PHASE_LABEL,
  INTERVIEW_PANELS,
  interviewPanel,
  interviewPanelOf,
  interviewPanelPatch,
  requestInterviewPanel,
  type InterviewPanel,
  type InterviewPanelId,
} from './ideaInterviewPanels';
import { SettingsRow, SettingsSelect, SettingsSwitch } from './IdeaSettingsControls';
import type {
  IdeaNodeAction,
  IdeaNodeBodyProps,
  IdeaNodeEnv,
  IdeaNodeKindModule,
} from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-node-interview.css';

/** Guests in a live room never see the interviewer's tools unless explicitly revealed. */
function useInterviewerView(): { allowed: boolean; live: boolean } {
  const viewer = useBoardViewer();
  const collab = useCanvasCollabOptional();
  return {
    allowed: viewer.role !== 'guest',
    live: viewer.inRoom && collab?.session.kind === 'interview',
  };
}

/** Tools with a Console settings switch follow it (the rest are always on). */
function useFeatureOn(panel: InterviewPanel): boolean {
  const config = useConsoleConfig();
  return !panel.feature || config.features[panel.feature] !== false;
}

function bodyKindFor(panel: InterviewPanel, live: boolean): string {
  return live && panel.liveBodyKind ? panel.liveBodyKind : panel.bodyKind;
}

function IdeaInterviewCardBody({ note, far, onStage = true }: IdeaNodeBodyProps) {
  const panel = interviewPanelOf(note);
  const { allowed, live } = useInterviewerView();
  const isRevealedToCandidate = note.meta?.revealedToCandidate === true;
  const featureOn = useFeatureOn(panel);
  // The tool's chunk and live form wait until the card is first seen up close.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const Icon = panel.icon;
  const farLabel = (
    <div className="idea-interview__far" data-panel={panel.id} aria-hidden="true">
      <Icon size={28} />
      <span>{panel.label}</span>
    </div>
  );
  if (!allowed && !isRevealedToCandidate) {
    return far ? (
      farLabel
    ) : (
      <div className="idea-interview idea-interview--notice" data-panel={panel.id}>
        <EyeOffIcon size={18} aria-hidden="true" />
        <p>Interviewer only</p>
        <span>{panel.label} stays private to the host.</span>
      </div>
    );
  }
  // Prep is a draft for starting the room; once it is live the brief it set up
  // lives in the session (Agenda & clock), so the draft stops being editable.
  if (live && panel.phase === 'prep' && panel.id !== 'launch') {
    return far ? (
      farLabel
    ) : (
      <div className="idea-interview idea-interview--notice" data-panel={panel.id}>
        <Icon size={18} aria-hidden="true" />
        <p>Used to start this room</p>
        <span>The live brief and agenda are on Agenda &amp; clock.</span>
        <button
          tabIndex={0}
          type="button"
          className="idea-interview__jump nodrag"
          onClick={() => requestInterviewPanel('brief')}
        >
          Open Agenda &amp; clock
        </button>
      </div>
    );
  }
  if (!featureOn) {
    return far ? (
      farLabel
    ) : (
      <div className="idea-interview idea-interview--notice" data-panel={panel.id}>
        <Icon size={18} aria-hidden="true" />
        <p>{panel.label} is off</p>
        <span>Turn it back on in More → Console settings.</span>
      </div>
    );
  }
  if (!seen) return farLabel;
  const loading = <p className="idea-interview__loading">Loading {panel.label}…</p>;
  // Once seen, the tool stays mounted when zoomed far out or panned away (only
  // covered), so a half-typed note or pasted résumé survives a zoom to fit.
  return (
    <div className="idea-interview-host" data-far={far || undefined}>
      {/* Focusable, so a click on its text focuses the tool (keys stay in it), not the card. */}
      <div className="idea-interview nodrag" data-panel={panel.id} tabIndex={-1}>
        <Suspense fallback={loading}>
          <IdeaInterviewPanel kind={bodyKindFor(panel, live)} fallback={loading} />
        </Suspense>
      </div>
      {far ? farLabel : null}
    </div>
  );
}

function InterviewBadge({ note }: IdeaNodeBodyProps) {
  const panel = interviewPanelOf(note);
  const isRevealed = note.meta?.revealedToCandidate === true;
  return (
    <span className="flex items-center gap-1.5">
      <span className="idea-interview__phase" data-phase={panel.phase}>
        {INTERVIEW_PANEL_PHASE_LABEL[panel.phase]}
      </span>
      {isRevealed && (
        <span
          className="idea-node__chip idea-node__chip--good"
          title="The candidate can see this tool"
        >
          Shared
        </span>
      )}
    </span>
  );
}

/** Only someone who may edit the board, and is not the candidate, decides what the candidate sees. */
function canReveal(board: Pick<IdeaBoardApi, 'canEdit'>, env: Pick<IdeaNodeEnv, 'role'>): boolean {
  return board.canEdit && env.role?.() !== 'guest';
}

function setRevealed(
  note: IdeaNote,
  board: IdeaBoardApi,
  env: IdeaNodeEnv,
  revealed: boolean,
): void {
  if (!canReveal(board, env)) return;
  const panel = interviewPanelOf(note);
  board.checkpoint();
  board.setNoteMeta(note.id, { revealedToCandidate: revealed ? true : null });
  env.notify(
    revealed ? `Revealed ${panel.label} to candidate` : `Hidden ${panel.label} from candidate`,
  );
}

function interviewActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const panel = interviewPanelOf(note);
  const actions: IdeaNodeAction[] = [];
  const isRevealed = note.meta?.revealedToCandidate === true;

  actions.push({
    id: 'toggle-reveal-candidate',
    label: isRevealed ? 'Hide from candidate' : 'Reveal to candidate',
    icon: isRevealed ? EyeOffIcon : EyeIcon,
    group: 'share',
    primary: true,
    active: isRevealed,
    disabled: !canReveal(board, env),
    run: () => setRevealed(note, board, env, !isRevealed),
  });

  if (panel.id === 'questions' || panel.id === 'notes') {
    actions.push({
      id: 'interview-notes-tool',
      label: 'Open session notes',
      icon: ArrowUpRightIcon,
      group: 'app',
      run: () => env.openTool('notes'),
    });
  }
  if (panel.id === 'brief') {
    actions.push({
      id: 'interview-timer-tool',
      label: 'Open stage timer',
      icon: ArrowUpRightIcon,
      group: 'app',
      run: () => env.openTool('timer'),
    });
  }
  return actions;
}

function InterviewSettings({ note, board, env }: IdeaNodeBodyProps) {
  const panel = interviewPanelOf(note);
  const host = canReveal(board, env);
  const revealed = note.meta?.revealedToCandidate === true;
  return (
    <>
      <SettingsRow label="Tool" hint={panel.description}>
        <SettingsSelect<InterviewPanelId>
          label="Tool"
          value={panel.id}
          options={INTERVIEW_PANELS.map((entry) => ({
            value: entry.id,
            label: `${INTERVIEW_PANEL_PHASE_LABEL[entry.phase]} · ${entry.label}`,
          }))}
          disabled={!host}
          onChange={(next) => {
            const chosen = interviewPanel(next);
            if (!chosen || chosen.id === panel.id) return;
            board.checkpoint();
            board.setNoteMeta(note.id, interviewPanelPatch(note, chosen.id));
            if (revealed)
              env.notify(`Hidden ${chosen.label} from candidate — reveal it to share it`);
            // A card still named after its tool follows the switch; a renamed one keeps its name.
            if (!note.title || note.title === panel.label) {
              board.updateNote(note.id, { title: chosen.label });
            }
          }}
        />
      </SettingsRow>
      <SettingsRow
        label="Shown to the candidate"
        hint={
          host
            ? 'Off: the tool stays private to the interviewer'
            : 'Only the interviewer decides what the candidate sees'
        }
      >
        <SettingsSwitch
          label="Shown to the candidate"
          checked={revealed}
          disabled={!host}
          onChange={(on) => setRevealed(note, board, env, on)}
        />
      </SettingsRow>
    </>
  );
}

export const INTERVIEW_NODE: IdeaNodeKindModule = {
  kind: 'interview',
  label: 'Interview',
  icon: MessagesSquareIcon,
  size: { width: 420, height: 500 },
  minSize: { width: 300, height: 220 },
  Body: IdeaInterviewCardBody,
  Badge: InterviewBadge,
  Settings: InterviewSettings,
  actions: interviewActions,
  edit: 'none',
  summary: (note: IdeaNote) => {
    const panel = interviewPanelOf(note);
    return `${panel.label} — ${panel.description}`;
  },
};
