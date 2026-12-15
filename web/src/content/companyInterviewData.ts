export interface ProblemAssociation {
  catalogId: number;
  companyIds: string[];
  datasetCompanyIds: string[];
}

export interface CompanyInterviewData {
  retrievedAt: string;
  dataset: { sourceId: string; label: string };
  reports: {
    sourceId: string;
    companyId: string;
    label: string;
    catalogIds: number[];
    reportedAt?: string;
  }[];
  aliases: Record<string, string>;
  problems: Record<string, ProblemAssociation>;
}

const evidenceFiles: Partial<Record<string, CompanyInterviewData>> =
  import.meta.glob<CompanyInterviewData>('./companyInterviews.data.json', {
    eager: true,
    import: 'default',
  });

export const companyInterviewData = evidenceFiles['./companyInterviews.data.json'];
