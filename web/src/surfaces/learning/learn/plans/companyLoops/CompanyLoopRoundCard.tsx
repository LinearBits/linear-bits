import { useMemo } from 'react';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  CircleIcon,
  ClockIcon,
  Code2Icon,
  CompassIcon,
  FlameIcon,
  LayersIcon,
  LockIcon,
  MessageSquareTextIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';
import { Accordion, AccordionItem } from '@linearbits/design/ui/Accordion';
import { useLiveTechSkills } from '@/content/techSkillsLive';
import { pagePath } from '@/lib/navigation/appRoute';
import type { CompanyInterviewRound, CompanyRoundKind } from '@/platform/api/companyLoopsApi';
import { TechSkillHoverTrigger } from '@/components/shared/TechSkillHoverCard';

const ROUND_KIND_LABEL: Record<CompanyRoundKind, string> = {
  coding: 'Coding & Algorithms',
  fullstack_debug: 'Full-Stack & Debugging',
  system_design: 'System Design',
  architecture: 'Architecture Deep Dive',
  behavioral: 'Behavioral & Leadership',
};

const COURSE_LABELS: Record<string, string> = {
  algorithms: 'Algorithms Course Map',
  design: 'System Design Course Map',
  database: 'SQL & Databases Map',
  'golang-tiny': 'Go (Micro) Map',
  'python-micro-coding': 'Python (Micro) Map',
  'java-micro-coding': 'Java (Micro) Map',
};

const SKILL_ACRONYMS: Readonly<Record<string, string>> = {
  api: 'API',
  aws: 'AWS',
  cdn: 'CDN',
  ci: 'CI',
  cd: 'CD',
  css: 'CSS',
  db: 'DB',
  dns: 'DNS',
  dom: 'DOM',
  gcp: 'GCP',
  grpc: 'gRPC',
  http: 'HTTP',
  https: 'HTTPS',
  jwt: 'JWT',
  ml: 'ML',
  oauth: 'OAuth',
  orm: 'ORM',
  rest: 'REST',
  rpc: 'RPC',
  sql: 'SQL',
  tls: 'TLS',
  ui: 'UI',
  ux: 'UX',
};

function formatSkillLabel(skillId: string): string {
  return skillId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      return SKILL_ACRONYMS[lower] ?? part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function RoundKindIcon({ kind }: { kind: CompanyRoundKind }) {
  switch (kind) {
    case 'coding':
      return <Code2Icon className="h-3.5 w-3.5" aria-hidden />;
    case 'fullstack_debug':
      return <FlameIcon className="h-3.5 w-3.5" aria-hidden />;
    case 'system_design':
    case 'architecture':
      return <LayersIcon className="h-3.5 w-3.5" aria-hidden />;
    case 'behavioral':
      return <UsersIcon className="h-3.5 w-3.5" aria-hidden />;
  }
}

export function CompanyLoopRoundCard({
  round,
  stepNumber,
  completed,
  onNavigateUrl,
  onToggleComplete,
}: {
  round: CompanyInterviewRound;
  stepNumber: number;
  completed: boolean;
  onNavigateUrl: (url: string) => void;
  onToggleComplete: () => void;
}) {
  const { skills: liveSkills } = useLiveTechSkills();
  const skillById = useMemo(
    () => new Map(liveSkills.map((skill) => [skill.id, skill])),
    [liveSkills],
  );
  const drillAllHref =
    round.skillIds.length > 0
      ? `${pagePath('tech')}?mode=questions&skills=${encodeURIComponent(round.skillIds.join(','))}`
      : null;
  return (
    <li
      className={`company-round-card ${completed ? 'is-completed' : ''} ${round.locked ? 'is-locked' : ''}`}
    >
      <div className="company-round-card__head">
        <div className="flex items-start gap-2.5">
          <span className="company-round-card__step" aria-hidden>
            {stepNumber}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="company-round-kind-pill">
                <RoundKindIcon kind={round.roundKind} />
                {ROUND_KIND_LABEL[round.roundKind]}
              </span>
              <span className="company-round-duration">
                <ClockIcon className="h-3 w-3" aria-hidden />
                {round.durationMinutes} min
              </span>
              {round.highCut ? (
                <span className="company-round-cut-pill">
                  <AlertTriangleIcon className="h-3 w-3" aria-hidden />
                  High-cut round
                </span>
              ) : null}
            </div>
            <h3 className="company-round-card__title">{round.title}</h3>
          </div>
        </div>

        {!round.locked ? (
          <button
            tabIndex={0}
            type="button"
            className={`company-round-check ${completed ? 'is-checked' : ''}`}
            aria-pressed={completed}
            onClick={onToggleComplete}
          >
            {completed ? (
              <CheckCircle2Icon className="h-4 w-4" aria-hidden />
            ) : (
              <CircleIcon className="h-4 w-4" aria-hidden />
            )}
            <span>{completed ? 'Prepared' : 'Mark prepared'}</span>
          </button>
        ) : (
          <span className="company-round-locked-pill">
            <LockIcon className="h-3 w-3" aria-hidden />
            Pro rubric
          </span>
        )}
      </div>

      <p className="company-round-card__summary">{round.summary}</p>

      {!round.locked ? (
        <>
          {round.highCut && round.highCutReason ? (
            <div className="company-round-warning">
              <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
              <p>
                <strong>Why candidates miss here: </strong>
                {round.highCutReason}
              </p>
            </div>
          ) : null}

          {round.whatItTests.length > 0 ? (
            <div className="company-round-rubric">
              <p className="company-round-subhead">
                <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
                What this round evaluates
              </p>
              <ul>
                {round.whatItTests.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {round.candidateTips.length > 0 ? (
            <Accordion>
              <AccordionItem title="Tips from candidates" meta={round.candidateTips.length}>
                <ul className="m-0 flex list-disc flex-col gap-1 ps-4">
                  {round.candidateTips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </AccordionItem>
            </Accordion>
          ) : null}

          {round.skillIds.length > 0 || round.courseSlugs.length > 0 ? (
            <div className="company-round-bridges">
              {round.courseSlugs.map((slug) => (
                <button
                  tabIndex={0}
                  key={slug}
                  type="button"
                  className="company-round-bridge-chip company-round-bridge-chip--course"
                  onClick={() => onNavigateUrl(`/learn/map/${encodeURIComponent(slug)}`)}
                >
                  <CompassIcon className="h-3 w-3" aria-hidden />
                  {COURSE_LABELS[slug] ?? slug}
                </button>
              ))}
              {round.skillIds.map((skillId) => {
                const href = `${pagePath('tech')}/${encodeURIComponent(skillId)}`;
                const liveSkill = skillById.get(skillId);
                const chip = (
                  <button
                    tabIndex={0}
                    type="button"
                    className="company-round-bridge-chip"
                    onClick={() => onNavigateUrl(href)}
                  >
                    <BookOpenIcon className="h-3 w-3" aria-hidden />
                    {formatSkillLabel(skillId)}
                  </button>
                );
                if (!liveSkill) {
                  return <span key={skillId}>{chip}</span>;
                }
                return (
                  <TechSkillHoverTrigger
                    key={skillId}
                    skill={liveSkill}
                    href={href}
                    onNavigate={(id) =>
                      onNavigateUrl(`${pagePath('tech')}/${encodeURIComponent(id)}`)
                    }
                    onOpenQuestions={(id) =>
                      onNavigateUrl(`${pagePath('tech')}/${encodeURIComponent(id)}?tab=theory`)
                    }
                  >
                    {chip}
                  </TechSkillHoverTrigger>
                );
              })}
              {drillAllHref ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="company-round-bridge-chip company-round-bridge-chip--course"
                  onClick={() => onNavigateUrl(drillAllHref)}
                >
                  <MessageSquareTextIcon className="h-3 w-3" aria-hidden />
                  Drill all round skills in Interview Bank →
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-xs text-ink3">
          Upgrade to Pro to unlock this round&apos;s evaluation rubric, high-cut breakdown,
          candidate tips, and linked Tech Hub &amp; Course drills.
        </p>
      )}
    </li>
  );
}
