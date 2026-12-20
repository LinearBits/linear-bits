import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authoringCatalog } from '../../src/plugins/authoringCatalog.testSupport';
import { INTERVIEW_COMPANIES } from '../../src/content/interviewCompanies';
import { companyFrequency, type CompanyReport } from '../lib/companyFrequency.mts';
import {
  resolvePrivateBitsPath,
  writablePrivateBitsPath,
} from '../../../scripts/lib/private-repo.mjs';

const monorepoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const here = new URL('../data/company-interviews/', import.meta.url);
const sourcePath = fileURLToPath(new URL('sources.json', here));
const reviewedPath = fileURLToPath(new URL('reviewed-matches.json', here));
const snapshotRel = 'web/scripts/data/company-interviews/snapshot.json';
const outputRel = 'web/src/content/companyInterviews.data.json';
const frequencyRel = 'backend/private/company-interviews/frequency.json';
const coverageRel = 'web/scripts/data/company-interviews/coverage.json';
const snapshotPath = resolvePrivateBitsPath(monorepoRoot, snapshotRel);
const outputPath = resolvePrivateBitsPath(monorepoRoot, outputRel);
const frequencyPath = resolvePrivateBitsPath(monorepoRoot, frequencyRel);
const coveragePath = resolvePrivateBitsPath(monorepoRoot, coverageRel);
const writeSnapshotPath = writablePrivateBitsPath(monorepoRoot, snapshotRel);
const writeOutputPath = writablePrivateBitsPath(monorepoRoot, outputRel);
const writeFrequencyPath = writablePrivateBitsPath(monorepoRoot, frequencyRel);
const writeCoveragePath = writablePrivateBitsPath(monorepoRoot, coverageRel);
const sources = JSON.parse(readFileSync(sourcePath, 'utf8'));
const reviewed: Record<string, { leetcodeId: number; reason: string }> = JSON.parse(
  readFileSync(reviewedPath, 'utf8'),
);
const options = new Set(process.argv.slice(2).filter((value) => value !== '--'));
for (const option of options) {
  if (!['--check', '--refresh'].includes(option)) throw new Error(`Unknown option: ${option}`);
}
if (options.has('--check') && options.has('--refresh'))
  throw new Error('Check and refresh are separate actions.');

if (options.has('--check') && !snapshotPath && !outputPath && !frequencyPath && !coveragePath) {
  console.log('Company interview evidence is absent from this checkout.');
  process.exit(0);
}

interface SnapshotEntry {
  id: number;
  title: string;
  companies: string[];
  sourceLine: number;
}

if (options.has('--refresh')) {
  const response = await fetch(sources.dataset.rawUrl);
  if (!response.ok) throw new Error(`Source download failed: ${response.status}`);
  const raw = await response.text();
  const input = JSON.parse(raw) as Record<
    string,
    { title: string; companies: Record<string, unknown> }
  >;
  const lines = raw.split('\n');
  const sourceLines = new Map<string, number>();
  lines.forEach((line, index) => {
    const match = /^ {4}"(\d+)": \{/.exec(line);
    if (match) sourceLines.set(match[1], index + 1);
  });
  const entries: SnapshotEntry[] = Object.entries(input).map(([id, entry]) => ({
    id: Number(id),
    title: entry.title,
    companies: INTERVIEW_COMPANIES.filter((company) =>
      Object.hasOwn(entry.companies, company.id === 'meta' ? 'facebook' : company.id),
    ).map((company) => company.id),
    sourceLine: sourceLines.get(id) ?? 0,
  }));
  if (!entries.length || entries.some((entry) => !entry.sourceLine))
    throw new Error('Source structure changed.');
  mkdirSync(dirname(writeSnapshotPath), { recursive: true });
  writeFileSync(
    writeSnapshotPath,
    `${JSON.stringify({ sourceSha256: createHash('sha256').update(raw).digest('hex'), entries }, null, 2)}\n`,
  );
}

const activeSnapshotPath = existsSync(writeSnapshotPath) ? writeSnapshotPath : snapshotPath;
if (!activeSnapshotPath || !existsSync(activeSnapshotPath)) {
  throw new Error(
    'Company interview snapshot.json is missing; run with --refresh in ../linear-private.',
  );
}
const snapshot: { sourceSha256: string; entries: SnapshotEntry[] } = JSON.parse(
  readFileSync(activeSnapshotPath, 'utf8'),
);
const normalizeTitle = (title: string) => title.toLowerCase().replace(/[^a-z0-9]/g, '');
const byTitle = new Map(snapshot.entries.map((entry) => [normalizeTitle(entry.title), entry]));
const byNumber = new Map(snapshot.entries.map((entry) => [entry.id, entry]));
const items = authoringCatalog.items
  .filter((item) => item.kind === 'problem')
  .sort((a, b) => a.id.localeCompare(b.id));
const unknownReviewed = [
  ...Object.keys(reviewed),
  ...Object.keys(sources.directProblemIdentities ?? {}),
].filter((id) => !items.some((item) => item.id === id));
if (unknownReviewed.length)
  throw new Error(`Reviewed item ids no longer exist: ${unknownReviewed.join(', ')}`);
const problems: Record<
  string,
  { catalogId: number; companyIds: string[]; datasetCompanyIds?: string[] }
> = {};
const aliases: Record<string, string> = {};
const coverage = items.map((item) => {
  const directIdentity = sources.directProblemIdentities?.[item.id];
  const datasetMatch = reviewed[item.id]
    ? byNumber.get(reviewed[item.id].leetcodeId)
    : byTitle.get(normalizeTitle(item.title));
  const match: SnapshotEntry | undefined =
    datasetMatch ??
    (directIdentity
      ? {
          id: directIdentity.leetcodeId,
          title: item.title,
          companies: [],
          sourceLine: 0,
        }
      : undefined);
  if (reviewed[item.id] && !match) throw new Error(`Reviewed catalog id not in source: ${item.id}`);
  const companyIds = new Set(match?.companies ?? []);
  const matchingReports = sources.reports.filter(
    (report: { leetcodeIds: number[] }) => match && report.leetcodeIds.includes(match.id),
  );
  matchingReports.forEach((report: { companyId: string }) => companyIds.add(report.companyId));
  if (directIdentity && !matchingReports.length)
    throw new Error(`Direct identity has no interview report: ${item.id}`);
  if (match && companyIds.size) {
    const datasetBacksAll = [...companyIds].every((id) => match.companies.includes(id));
    problems[item.id] = {
      companyIds: INTERVIEW_COMPANIES.filter((company) => companyIds.has(company.id)).map(
        (company) => company.id,
      ),
      catalogId: match.id,
      ...(datasetBacksAll ? {} : { datasetCompanyIds: match.companies }),
    };
    if (item.pluginId && item.pluginId !== item.id) aliases[item.pluginId] = item.id;
  }
  return {
    id: item.id,
    pluginId: item.pluginId,
    title: item.title,
    status: problems[item.id] ? 'reported' : 'no-supported-match',
    ...(match ? { catalogId: match.id } : {}),
    companyIds: problems[item.id]?.companyIds ?? [],
    reason:
      reviewed[item.id]?.reason ??
      directIdentity?.reason ??
      (match
        ? companyIds.size
          ? 'Exact normalized title in the public company dataset.'
          : 'Exact problem identity exists, but no report supports one of the selected companies.'
        : 'No exact identity match in the reviewed sources; company tags withheld.'),
  };
});

const { retrievedAt } = sources;
const { sourceId, label } = sources.dataset;
const reports: CompanyReport[] = sources.reports.map(
  (report: {
    sourceId: string;
    companyId: string;
    label: string;
    leetcodeIds: number[];
    reportedAt?: string;
  }) => ({
    sourceId: report.sourceId,
    companyId: report.companyId,
    label: report.label,
    ...(report.reportedAt ? { reportedAt: report.reportedAt } : {}),
    catalogIds: report.leetcodeIds,
  }),
);
// Ships in the browser bundle, so it names companies only. Exact scores, report
// dates and counts are Pro and go to the server's private file.
const output = { retrievedAt, dataset: { sourceId, label }, aliases, problems };
const frequency = {
  maxCompanies: INTERVIEW_COMPANIES.length,
  aliases,
  items: Object.fromEntries(
    Object.entries(problems).map(([id, problem]) => [
      id,
      companyFrequency(problem, reports, INTERVIEW_COMPANIES.length),
    ]),
  ),
};
const audit = {
  retrievedAt,
  datasetRevision: sources.dataset.revision,
  datasetSha256: snapshot.sourceSha256,
  totalProblems: items.length,
  reportedProblems: Object.keys(problems).length,
  unmatchedProblems: items.length - Object.keys(problems).length,
  companies: INTERVIEW_COMPANIES.map((company) => ({
    id: company.id,
    problems: Object.values(problems).filter((problem) => problem.companyIds.includes(company.id))
      .length,
  })),
  problems: coverage,
};
let stale = false;
for (const [readPath, writePath, value] of [
  [outputPath, writeOutputPath, output],
  [frequencyPath, writeFrequencyPath, frequency],
  [coveragePath, writeCoveragePath, audit],
] as const) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  if (options.has('--check')) {
    if (!readPath || !existsSync(readPath) || readFileSync(readPath, 'utf8') !== text) {
      console.error(`Out of date: ${readPath ?? writePath}`);
      stale = true;
    }
  } else {
    mkdirSync(dirname(writePath), { recursive: true });
    writeFileSync(writePath, text);
  }
}
console.log(
  `${audit.totalProblems} problems reviewed; ${audit.reportedProblems} with company reports; ${audit.unmatchedProblems} without a supported match.`,
);
if (stale) process.exitCode = 1;
