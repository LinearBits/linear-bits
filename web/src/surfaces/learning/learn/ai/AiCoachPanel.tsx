import {
  AiCoachPanelLive,
  type AiCoachPanelProps,
  type AiCoachTestEvidence,
} from './AiCoachPanel.live';
import { useAiCoachAvailable } from './useAiCoachAvailable';
import './ai-coach.css';

export type { AiCoachPanelProps, AiCoachTestEvidence };

/**
 * Public AI Coach surface. Renders nothing while the flag is off so hosts can
 * hide the Coach tab. When on, mounts the live coaching UI.
 */
export function AiCoachPanel(props: AiCoachPanelProps) {
  const available = useAiCoachAvailable();
  if (!available) return null;
  return <AiCoachPanelLive {...props} />;
}
