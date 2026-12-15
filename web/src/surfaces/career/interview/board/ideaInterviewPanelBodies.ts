/**
 * Panel bodies for interview cards, loaded on demand (the same chunk the old
 * canvas loaded) so the Ideas board never pulls the interview console up front.
 */
import type { ComponentType } from 'react';
import { INTERVIEW_PANEL_BODIES } from '../interviewPanelBodies';
import { PrepLaunchBody } from '@/surfaces/career/interview/console/panels/prep';

export const IDEA_INTERVIEW_BODIES: Record<string, ComponentType> = {
  ...INTERVIEW_PANEL_BODIES,
  'prep-launch': PrepLaunchBody,
};
