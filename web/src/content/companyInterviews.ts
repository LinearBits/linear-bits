import { companyInterviewData, type ProblemAssociation } from './companyInterviewData';
import { getInterviewCompany, type InterviewCompany } from './interviewCompanies';
import { hasOwn } from '@/lib/runtime/hasOwn';

export { getInterviewCompany, INTERVIEW_COMPANIES } from './interviewCompanies';

interface CompanyInterviewEvidence {
  sourceId: string;
  label: string;
  url?: string;
  kind: 'community-report' | 'community-dataset';
  retrievedAt: string;
}

export interface ProblemCompanyEvidence {
  readonly company: InterviewCompany;
  readonly evidence: readonly CompanyInterviewEvidence[];
}

export type ProblemIdentity = string | { id: string; pluginId?: string; source?: { url: string } };
const NO_EVIDENCE: readonly ProblemCompanyEvidence[] = Object.freeze([]);

function buildEvidenceByAssociation(): ReadonlyMap<
  ProblemAssociation,
  readonly ProblemCompanyEvidence[]
> {
  const data = companyInterviewData;
  const byAssociation = new Map<ProblemAssociation, readonly ProblemCompanyEvidence[]>();
  if (!data) return byAssociation;
  for (const association of Object.values(data.problems)) {
    const matches = association.companyIds.flatMap((companyId) => {
      const company = getInterviewCompany(companyId);
      if (!company) return [];
      const inDataset = (association.datasetCompanyIds ?? association.companyIds).includes(
        companyId,
      );
      const evidence: CompanyInterviewEvidence[] = [
        inDataset
          ? {
              sourceId: data.dataset.sourceId,
              label: data.dataset.label,
              kind: 'community-dataset',
              retrievedAt: data.retrievedAt,
            }
          : {
              sourceId: 'community-report',
              label: 'Community interview report',
              kind: 'community-report',
              retrievedAt: data.retrievedAt,
            },
      ];
      return [
        Object.freeze({
          company,
          evidence: Object.freeze(evidence.map((source) => Object.freeze(source))),
        }),
      ];
    });
    byAssociation.set(association, Object.freeze(matches));
  }
  return byAssociation;
}

const EVIDENCE_BY_ASSOCIATION = buildEvidenceByAssociation();

export function resolveProblemEntry<T>(
  problem: ProblemIdentity,
  aliases: Readonly<Record<string, string>>,
  entries: Readonly<Record<string, T>>,
): T | undefined {
  const ids = typeof problem === 'string' ? [problem] : [problem.id, problem.pluginId];
  for (const rawId of ids) {
    if (!rawId) continue;
    const id = rawId.trim();
    const alias = hasOwn(aliases, id) ? aliases[id] : undefined;
    const entry = hasOwn(entries, id) ? entries[id] : alias ? entries[alias] : undefined;
    if (entry) return entry;
  }
  return undefined;
}

export function getProblemCompanyEvidence(
  problem: ProblemIdentity,
): readonly ProblemCompanyEvidence[] {
  const data = companyInterviewData;
  if (!data) return NO_EVIDENCE;
  const association = resolveProblemEntry(problem, data.aliases, data.problems);
  if (!association) return NO_EVIDENCE;
  return EVIDENCE_BY_ASSOCIATION.get(association) ?? NO_EVIDENCE;
}
