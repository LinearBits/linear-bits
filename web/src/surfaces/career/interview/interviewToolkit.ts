import {
  BookMarkedIcon,
  CalendarClockIcon,
  LayoutTemplateIcon,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';

export interface InterviewTool {
  id: 'interview-canvas' | 'plans' | 'my-interviews';
  icon: LucideIcon;
  title: string;
  subtitle: string;
  c1: string;
  /**
   * The flags the tile's destination route enforces. Declared on the tool so
   * every renderer filters identically — the grid used to gate only the canvas
   * tile and the account menu only the canvas item, which handed out Practice
   * and My-interviews links to routes that answer "unavailable".
   */
  flags: readonly FeatureFlagKey[];
}

export const INTERVIEW_TOOLS: InterviewTool[] = [
  {
    id: 'interview-canvas',
    icon: LayoutTemplateIcon,
    title: 'Collaboration board',
    subtitle: 'Code, whiteboard + interview tools',
    c1: '#6366f1',
    flags: ['interview_canvas'],
  },
  {
    id: 'plans',
    icon: BookMarkedIcon,
    // The tile opens the Practice hub; "Code" named no surface in the product.
    title: 'Practice',
    subtitle: 'Interview prep',
    c1: '#16c79a',
    flags: ['plans'],
  },
  {
    id: 'my-interviews',
    icon: CalendarClockIcon,
    title: 'My interviews',
    subtitle: 'Past interview sessions',
    c1: '#0ea5e9',
    flags: ['interview'],
  },
];

/** The toolkit tiles this visitor may actually open. */
export function useAvailableInterviewTools(): InterviewTool[] {
  const gate = useFeatureGate();
  return INTERVIEW_TOOLS.filter((tool) => gate(tool.flags));
}
