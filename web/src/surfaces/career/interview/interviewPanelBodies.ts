import type { ComponentType } from 'react';
import {
  InterviewBriefPanelBody,
  InterviewCoveragePanelBody,
  InterviewEvaluationPanelBody,
  InterviewExportPanelBody,
  InterviewNotesPanelBody,
  InterviewQuestionsPanelBody,
  InterviewRecapPanelBody,
  InterviewResumePanelBody,
  InterviewRoomPanelBody,
  InterviewScorecardPanelBody,
  InterviewSessionPanelBody,
  InterviewTimelinePanelBody,
} from './interviewWidgets';
import {
  PrepAgendaBody,
  PrepBriefBody,
  PrepDefaultsBody,
  PrepLoopBody,
  PrepQuestionsBody,
} from './console/panels/prep';
import { INTERVIEW_PANEL_KINDS } from '@/surfaces/learning/panels/interviewPanelKinds';

/**
 * Interview / prep panel bodies — kept out of the learn problem-open chunk.
 * Loaded on demand when PanelBody hits an interview or prep kind.
 */
export const INTERVIEW_PANEL_BODIES: Record<string, ComponentType> = {
  'interview-session': InterviewSessionPanelBody,
  'interview-evaluation': InterviewEvaluationPanelBody,
  'interview-room': InterviewRoomPanelBody,
  'interview-brief': InterviewBriefPanelBody,
  'interview-timeline': InterviewTimelinePanelBody,
  'interview-scorecard': InterviewScorecardPanelBody,
  'interview-export': InterviewExportPanelBody,
  'interview-recap': InterviewRecapPanelBody,
  'interview-questions': InterviewQuestionsPanelBody,
  'interview-notes': InterviewNotesPanelBody,
  'interview-resume': InterviewResumePanelBody,
  'interview-coverage': InterviewCoveragePanelBody,
  'prep-brief': PrepBriefBody,
  'prep-loop': PrepLoopBody,
  'prep-agenda': PrepAgendaBody,
  'prep-questions': PrepQuestionsBody,
  'prep-defaults': PrepDefaultsBody,
};

/** Guard: every kind id in INTERVIEW_PANEL_KINDS must have a body (and vice versa). */
const bodyKeys = Object.keys(INTERVIEW_PANEL_BODIES);
if (
  import.meta.env.DEV &&
  (bodyKeys.length !== INTERVIEW_PANEL_KINDS.size ||
    bodyKeys.some((key) => !INTERVIEW_PANEL_KINDS.has(key)))
) {
  throw new Error('INTERVIEW_PANEL_BODIES and INTERVIEW_PANEL_KINDS are out of sync');
}
