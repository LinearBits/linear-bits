import {
  AlarmClockIcon,
  AwardIcon,
  BrainCircuitIcon,
  Code2Icon,
  LandmarkIcon,
  ListChecksIcon,
  UsersIcon,
} from 'lucide-react';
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
              tabIndex={0}
              type="button"
              onClick={() => onOpenTool('/learn/plans')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <ListChecksIcon className="size-3.5" />
              </span>
              <span>Practice Plans</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onOpenTool('/learn/plans?practiceView=sessions')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <AlarmClockIcon className="size-3.5" />
              </span>
              <span>Timed Mock</span>
            </button>
          </>
        ) : null}

        {memoryLinkOn ? (
          <>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onOpenTool('/learn/memory')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <LandmarkIcon className="size-3.5" />
              </span>
              <span>Memory System</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onOpenTool('/learn/memory/code-to-pattern')}
              className="learn-career-tools__item"
            >
              <span className="learn-career-tools__icon" aria-hidden>
                <Code2Icon className="size-3.5" />
              </span>
              <span>Code to Pattern</span>
            </button>
          </>
        ) : null}

        {certificationsLinkOn ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => onOpenTool('/learn/certifications')}
            className="learn-career-tools__item"
          >
            <span className="learn-career-tools__icon" aria-hidden>
              <AwardIcon className="size-3.5" />
            </span>
            <span>Certifications</span>
          </button>
        ) : null}

        {collabLinkOn ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => useCollabBridgeStore.getState().openHub('overview')}
            className="learn-career-tools__item"
          >
            <span className="learn-career-tools__icon" aria-hidden>
              <ProLockGlyph locked={canvasLocked}>
                <UsersIcon className="size-3.5" />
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
            tabIndex={0}
            type="button"
            onClick={() => onOpenTool('/learn/analytics')}
            className="learn-career-tools__item"
          >
            <span className="learn-career-tools__icon" aria-hidden>
              <BrainCircuitIcon className="size-3.5" />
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
