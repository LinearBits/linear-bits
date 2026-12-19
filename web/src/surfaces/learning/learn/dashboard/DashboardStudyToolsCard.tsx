import { AlarmClock, Award, BrainCircuit, Code2, Landmark, ListChecks, Users } from 'lucide-react';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { useCollabBridgeStore } from '@/store/collab';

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
      className="learn-tools-section"
      data-testid="career-collab-ai-card"
    >
      <header className="learn-tools-section__head">
        <h3 id="learn-study-tools-title">Study tools &amp; collaboration</h3>
      </header>

      <div className="learn-career-tools">
        {plansLinkOn ? (
          <>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/plans')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <ListChecks className="size-3.5" />
              </span>
              <span>Practice Plans</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/plans?practiceView=sessions')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <AlarmClock className="size-3.5" />
              </span>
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
              <span className="learn-career-tools__icon" aria-hidden>
                <Landmark className="size-3.5" />
              </span>
              <span>Memory System</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('/learn/memory/code-to-pattern')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <Code2 className="size-3.5" />
              </span>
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
            <span className="learn-career-tools__icon" aria-hidden>
              <Award className="size-3.5" />
            </span>
            <span>Certifications</span>
          </button>
        ) : null}

        {collabLinkOn ? (
          <button
            type="button"
            onClick={() => useCollabBridgeStore.getState().openHub('overview')}
            className="learn-career-tools__item"
          >
            <span className="learn-career-tools__icon" aria-hidden>
              <ProLockGlyph locked={canvasLocked}>
                <Users className="size-3.5" />
              </ProLockGlyph>
            </span>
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
            <span className="learn-career-tools__icon" aria-hidden>
              <BrainCircuit className="size-3.5" />
            </span>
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
