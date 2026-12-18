import {
  AlarmClock,
  Award,
  BrainCircuit,
  Code2,
  Landmark,
  ListChecks,
  Sparkles,
  Users,
} from 'lucide-react';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';

export interface DashboardStudyToolsCardProps {
  plansLinkOn: boolean;
  memoryLinkOn: boolean;
  certificationsLinkOn: boolean;
  collabLinkOn: boolean;
  analyticsLinkOn: boolean;
  canvasLocked: boolean;
  savedCoachCount: number;
  onOpenTool: (href: string) => void;
}

export function DashboardStudyToolsCard({
  plansLinkOn,
  memoryLinkOn,
  certificationsLinkOn,
  collabLinkOn,
  analyticsLinkOn,
  canvasLocked,
  savedCoachCount,
  onOpenTool,
}: DashboardStudyToolsCardProps) {
  return (
    <section
      aria-labelledby="learn-study-tools-title"
      className="rounded-lg border border-edge bg-panel p-4"
      data-testid="career-collab-ai-card"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
          <h3 id="learn-study-tools-title" className="text-sm font-semibold leading-snug text-ink">
            Study Tools &amp; Collaboration
          </h3>
        </div>
      </header>

      <div className="learn-career-tools">
        {plansLinkOn ? (
          <>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/plans')}
              className="learn-career-tools__item"
            >
              <ListChecks className="size-4 shrink-0 text-accent" aria-hidden />
              <span>Practice Plans</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/plans?practiceView=sessions')}
              className="learn-career-tools__item"
            >
              <AlarmClock className="size-4 shrink-0 text-accent" aria-hidden />
              <span>Timed Mock</span>
            </button>
          </>
        ) : null}

        {memoryLinkOn ? (
          <>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/memory')}
              className="learn-career-tools__item"
            >
              <Landmark className="size-4 shrink-0 text-accent" aria-hidden />
              <span>Memory System</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/memory/code-to-pattern')}
              className="learn-career-tools__item"
            >
              <Code2 className="size-4 shrink-0 text-accent" aria-hidden />
              <span>Code to Pattern</span>
            </button>
          </>
        ) : null}

        {certificationsLinkOn ? (
          <button
            type="button"
            onClick={() => onOpenTool('/learn/certifications')}
            className="learn-career-tools__item"
          >
            <Award className="size-4 shrink-0 text-accent" aria-hidden />
            <span>Certifications</span>
          </button>
        ) : null}

        {collabLinkOn ? (
          <button
            type="button"
            onClick={() => onOpenTool('/interviews')}
            className="learn-career-tools__item"
          >
            <ProLockGlyph locked={canvasLocked}>
              <Users className="size-4 shrink-0 text-accent" aria-hidden />
            </ProLockGlyph>
            <span>
              Mock Interviews
              {canvasLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
            </span>
          </button>
        ) : null}

        {analyticsLinkOn ? (
          <button
            type="button"
            onClick={() => onOpenTool('/learn/analytics')}
            className="learn-career-tools__item"
          >
            <BrainCircuit className="size-4 shrink-0 text-accent" aria-hidden />
            <span>
              Analytics
              {savedCoachCount > 0 ? ` (${savedCoachCount})` : ''}
            </span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
