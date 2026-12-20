export interface CompanyReport {
  sourceId: string;
  companyId: string;
  label: string;
  catalogIds: readonly number[];
  reportedAt?: string;
}

export interface CompanyFrequency {
  companyCount: number;
  /** 0..100: company coverage plus a small weight for direct reports. */
  score: number;
  tier: 'high' | 'medium' | 'low';
  reportCount: number;
  latestReportedAt?: string;
  recency: 'recent' | 'classic';
  reports: Omit<CompanyReport, 'catalogIds'>[];
}

const year = (raw: string | undefined) => Number(/^(\d{4})/.exec(raw?.trim() ?? '')?.[1] ?? 0);

export function companyFrequency(
  problem: { catalogId: number; companyIds: readonly string[] },
  allReports: readonly CompanyReport[],
  maxCompanies: number,
): CompanyFrequency {
  const reports = allReports.filter(
    (report) =>
      problem.companyIds.includes(report.companyId) &&
      report.catalogIds.includes(problem.catalogId),
  );
  const companyCount = problem.companyIds.length;
  const latestReportedAt = reports
    .flatMap((report) => (year(report.reportedAt) ? [report.reportedAt!] : []))
    .sort()
    .at(-1);
  const breadth = (companyCount / maxCompanies) * 90;
  const score = Math.min(100, Math.max(8, Math.round(breadth + Math.min(10, reports.length * 4))));
  return {
    companyCount,
    score,
    tier:
      companyCount >= 7 || (companyCount >= 5 && reports.length > 0)
        ? 'high'
        : companyCount >= 3
          ? 'medium'
          : 'low',
    reportCount: reports.length,
    ...(latestReportedAt ? { latestReportedAt } : {}),
    recency: year(latestReportedAt) >= 2024 ? 'recent' : 'classic',
    reports: reports.map(({ sourceId, companyId, label, reportedAt }) => ({
      sourceId,
      companyId,
      label,
      ...(reportedAt ? { reportedAt } : {}),
    })),
  };
}
