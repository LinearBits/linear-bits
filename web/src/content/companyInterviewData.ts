export interface ProblemAssociation {
  catalogId: number;
  companyIds: string[];
  /** Present only when the dataset backs some of the companies, not all. */
  datasetCompanyIds?: string[];
}

/** Public company names only. Scores and report dates come from the Pro API. */
export interface CompanyInterviewData {
  retrievedAt: string;
  dataset: { sourceId: string; label: string };
  aliases: Record<string, string>;
  problems: Record<string, ProblemAssociation>;
}

const evidenceFiles: Partial<Record<string, CompanyInterviewData>> =
  import.meta.glob<CompanyInterviewData>('./companyInterviews.data.json', {
    eager: true,
    import: 'default',
  });

export const companyInterviewData = evidenceFiles['./companyInterviews.data.json'];
