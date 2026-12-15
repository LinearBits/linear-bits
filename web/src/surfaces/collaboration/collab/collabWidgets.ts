import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { COLLAB_CHAT_WIDGET } from './CollabChatWidget';
import { COLLAB_COMMENTS_WIDGET } from './CollabCommentsWidget';
import { COLLAB_INTERVIEW_SETTINGS_WIDGET } from './CollabInterviewSettingsWidget';
import { COLLAB_SESSION_WIDGET } from './CollabSessionWidget';

/** The collaboration tab's sidebar widgets; each one lives in its own module. */
export const COLLAB_WIDGETS: CanvasWidget[] = [
  COLLAB_SESSION_WIDGET,
  COLLAB_CHAT_WIDGET,
  COLLAB_INTERVIEW_SETTINGS_WIDGET,
  COLLAB_COMMENTS_WIDGET,
];
