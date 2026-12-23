import type { CSSProperties } from 'react';
import { ArrowUpRightIcon, CompassIcon } from 'lucide-react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import type { CompanyLoopLevel } from '@/platform/api/companyLoopsApi';
import { useCompanyLoopsController } from './useCompanyLoopsController';
import './company-loops.css';

const LEVEL_NAMES: Record<CompanyLoopLevel, string> = {
  junior: 'Intern / New Grad',
  mid: 'Mid-Level SWE',
  senior: 'Senior & Staff',
};

export function PlanDetailCompanyLoopBar({
  companyId,
  onOpenPlaybook,
}: {
  companyId: string;
  onOpenPlaybook: (companyId: string, level?: CompanyLoopLevel) => void;
}) {
  const company = getInterviewCompany(companyId);
  const controller = useCompanyLoopsController();
  const playbook = controller.playbooks.find((p) => p.companyId === companyId);
  const progress = controller.progressFor(companyId);

  if (!company) return null;

  const activeLevel: CompanyLoopLevel = progress?.targetLevel ?? 'junior';
  const roundsInLevel = (playbook?.rounds ?? []).filter((r) => r.level === activeLevel);
  const completedCount = roundsInLevel.filter((r) =>
    progress?.completedRoundIds.includes(r.id),
  ).length;

  return (
    <div
      className="company-detail-loop-bar"
      style={{ '--company-practice-color': company.color } as CSSProperties}
      role="region"
      aria-label={`${company.name} interview loop context`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <CompanyAvatar company={company} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink">
            <CompassIcon className="mr-1 inline h-3.5 w-3.5 text-accent" aria-hidden />
            {company.name} Interview Loop · {LEVEL_NAMES[activeLevel]}
          </p>
          <p className="truncate text-2xs text-ink3">
            {playbook
              ? `${completedCount}/${roundsInLevel.length} rounds checked · ${playbook.typicalTimeline}`
              : 'View round-by-round rubrics, high-cut callouts, and Tech Hub prep bridges'}
          </p>
        </div>
      </div>
      <button
        tabIndex={0}
        type="button"
        className="company-detail-loop-bar__cta"
        onClick={() => onOpenPlaybook(companyId, activeLevel)}
      >
        Open loop playbook
        <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
