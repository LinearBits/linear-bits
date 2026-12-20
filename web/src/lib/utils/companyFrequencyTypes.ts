export interface CompanyFrequencyItem {
  companyCount: number;
  score: number;
  tier: 'high' | 'medium' | 'low';
  reportCount: number;
  latestReportedAt?: string;
  recency: 'recent' | 'classic';
  reports: { sourceId: string; companyId: string; label: string; reportedAt?: string }[];
}

export interface CompanyFrequencyPayload {
  /** False where the licensed dataset is not installed. */
  available: boolean;
  maxCompanies: number;
  aliases: Record<string, string>;
  items: Record<string, CompanyFrequencyItem>;
}
