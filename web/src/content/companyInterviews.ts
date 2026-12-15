import {
  companyInterviewData,
  type CompanyInterviewData,
  type ProblemAssociation,
} from './companyInterviewData';
import { getInterviewCompany, type InterviewCompany } from './interviewCompanies';
import { hasOwn } from '@/lib/runtime/hasOwn';

export { getInterviewCompany, INTERVIEW_COMPANIES } from './interviewCompanies';

interface CompanyInterviewEvidence {
  sourceId: string;
  label: string;
  url?: string;
  kind: 'community-report' | 'community-dataset';
  retrievedAt: string;
  reportedAt?: string;
}

export interface ProblemCompanyEvidence {
  readonly company: InterviewCompany;
  readonly evidence: readonly CompanyInterviewEvidence[];
}

type ProblemIdentity = string | { id: string; pluginId?: string; source?: { url: string } };
const evidenceCache = new Map<ProblemAssociation, readonly ProblemCompanyEvidence[]>();
const NO_EVIDENCE: readonly ProblemCompanyEvidence[] = Object.freeze([]);

function associationFor(
  problem: ProblemIdentity,
  { aliases, problems }: CompanyInterviewData,
): ProblemAssociation | undefined {
  const ids = typeof problem === 'string' ? [problem] : [problem.id, problem.pluginId];
  for (const rawId of ids) {
    if (!rawId) continue;
    const id = rawId.trim();
    const alias = hasOwn(aliases, id) ? aliases[id] : undefined;
    const association = hasOwn(problems, id) ? problems[id] : alias ? problems[alias] : undefined;
    if (association) return association;
  }
  return undefined;
}

export function getProblemCompanyEvidence(
  problem: ProblemIdentity,
): readonly ProblemCompanyEvidence[] {
  const data = companyInterviewData;
  if (!data) return NO_EVIDENCE;
  const association = associationFor(problem, data);
  if (!association) return NO_EVIDENCE;
  const cached = evidenceCache.get(association);
  if (cached) return cached;
  const matches = association.companyIds.flatMap((companyId) => {
    const company = getInterviewCompany(companyId);
    if (!company) return [];
    const reports = data.reports.filter(
      (report) =>
        report.companyId === companyId && report.catalogIds.includes(association.catalogId),
    );
    const evidence: CompanyInterviewEvidence[] = reports.map((report) => {
      const item: CompanyInterviewEvidence = {
        sourceId: report.sourceId,
        label: report.label,
        kind: 'community-report',
        retrievedAt: data.retrievedAt,
      };
      if (typeof report.reportedAt === 'string') {
        item.reportedAt = report.reportedAt;
      }
      return item;
    });
    if (association.datasetCompanyIds.includes(companyId))
      evidence.push({
        sourceId: data.dataset.sourceId,
        label: data.dataset.label,
        kind: 'community-dataset',
        retrievedAt: data.retrievedAt,
      });
    return [
      Object.freeze({
        company,
        evidence: Object.freeze(evidence.map((source) => Object.freeze(source))),
      }),
    ];
  });
  const result = Object.freeze(matches);
  evidenceCache.set(association, result);
  return result;
}
