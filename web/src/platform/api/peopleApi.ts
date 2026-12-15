/**
 * One account across Learn, Jobs and the ERP (`GET /api/people/me`). The admin
 * People directory reads the same shape for staff, so the parser lives here,
 * below both. Every field is read defensively: a missing or mistyped value
 * becomes empty, never a crash.
 */
import { platformFetchResult } from './platformClient';

interface PeopleCourse {
  readonly courseId: string;
  /** 0..1 */
  readonly progress: number;
  readonly enrolledAt: string;
  readonly completedAt: string;
}

export interface PeopleLearn {
  readonly enrolled: number;
  readonly completed: number;
  readonly credentials: number;
  readonly courses: readonly PeopleCourse[];
}

interface PeopleApplication {
  readonly id: string;
  readonly organizationName: string;
  readonly jobTitle: string;
  readonly stage: string;
  readonly submittedAt: string;
}

export interface PeopleEmployer {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly role: string;
  readonly status: string;
  readonly erpLinked: boolean;
}

export interface PeopleJobs {
  readonly resumes: number;
  readonly applicationCount: number;
  readonly applications: readonly PeopleApplication[];
  readonly employers: readonly PeopleEmployer[];
}

interface PeopleErpCompany {
  readonly id: string;
  readonly name: string;
  readonly role: string;
}

export interface PeopleErpRecord {
  readonly id: string;
  readonly companyId: string;
  readonly companyName: string;
  readonly name: string;
  readonly status: string;
}

export interface PeopleErpWorkspace {
  readonly tenantId: string;
  readonly tenantName: string;
  readonly role: string;
  readonly launchPath: string;
  readonly companies: readonly PeopleErpCompany[];
  readonly employees: readonly PeopleErpRecord[];
  readonly customers: readonly PeopleErpRecord[];
}

export interface PeopleErp {
  /** False where the ERP is not served or is off; then nothing else is said. */
  readonly available: boolean;
  readonly emailVerified: boolean;
  readonly workspaces: readonly PeopleErpWorkspace[];
}

export interface PeoplePresence {
  readonly profileId: string;
  /** Null while Learn is off. */
  readonly learn: PeopleLearn | null;
  /** Null while Jobs is off. */
  readonly jobs: PeopleJobs | null;
  readonly erp: PeopleErp;
}

type Row = Record<string, unknown>;

function record(value: unknown): Row | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : null;
}

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(record).filter((r): r is Row => r !== null) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function share(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function parseLearn(value: unknown): PeopleLearn | null {
  const body = record(value);
  if (!body) return null;
  return {
    enrolled: count(body['enrolled']),
    completed: count(body['completed']),
    credentials: count(body['credentials']),
    courses: rows(body['courses'])
      .map((c) => ({
        courseId: text(c['courseId']),
        progress: share(c['progress']),
        enrolledAt: text(c['enrolledAt']),
        completedAt: text(c['completedAt']),
      }))
      .filter((c) => c.courseId),
  };
}

/** An account's places on employer hiring teams. */
export function parsePeopleEmployers(value: unknown): PeopleEmployer[] {
  return rows(value)
    .map((e) => ({
      organizationId: text(e['organizationId']),
      organizationName: text(e['organizationName']) || text(e['organizationId']),
      role: text(e['role']),
      status: text(e['status']),
      erpLinked: e['erpLinked'] === true,
    }))
    .filter((e) => e.organizationId);
}

function parseJobs(value: unknown): PeopleJobs | null {
  const body = record(value);
  if (!body) return null;
  const applications = rows(body['applications'])
    .map((a) => ({
      id: text(a['id']),
      organizationName: text(a['organizationName']),
      jobTitle: text(a['jobTitle']),
      stage: text(a['stage']),
      submittedAt: text(a['submittedAt']),
    }))
    .filter((a) => a.id);
  return {
    resumes: count(body['resumes']),
    applicationCount: Math.max(count(body['applicationCount']), applications.length),
    applications,
    employers: parsePeopleEmployers(body['employers']),
  };
}

function parseErpRecords(value: unknown): PeopleErpRecord[] {
  return rows(value)
    .map((r) => ({
      id: text(r['id']),
      companyId: text(r['companyId']),
      companyName: text(r['companyName']),
      name: text(r['name']),
      status: text(r['status']),
    }))
    .filter((r) => r.id);
}

function parseErp(value: unknown): PeopleErp {
  const body = record(value);
  if (!body || body['available'] !== true) {
    return { available: false, emailVerified: false, workspaces: [] };
  }
  return {
    available: true,
    emailVerified: body['emailVerified'] === true,
    workspaces: rows(body['workspaces'])
      .map((w) => ({
        tenantId: text(w['tenantId']),
        tenantName: text(w['tenantName']) || text(w['tenantId']),
        role: text(w['role']),
        launchPath: text(w['launchPath']),
        companies: rows(w['companies'])
          .map((c) => ({ id: text(c['id']), name: text(c['name']), role: text(c['role']) }))
          .filter((c) => c.id),
        employees: parseErpRecords(w['employees']),
        customers: parseErpRecords(w['customers']),
      }))
      .filter((w) => w.tenantId),
  };
}

/** Reads a presence body; anything unreadable comes back as "off". */
export function parsePeoplePresence(value: unknown): PeoplePresence {
  const body = record(value);
  return {
    profileId: text(body?.['profileId']),
    learn: parseLearn(body?.['learn']),
    jobs: parseJobs(body?.['jobs']),
    erp: parseErp(body?.['erp']),
  };
}

/**
 * Where "Open" takes a member: the ERP deep link that switches to this
 * workspace (`/erp?tenant=…`, read by the ERP's WorkspaceGate), on the
 * workspace's own `/erp/…` launch path when it names one.
 */
export function erpWorkspaceHref(workspace: Pick<PeopleErpWorkspace, 'tenantId' | 'launchPath'>) {
  const path = workspace.launchPath;
  const base = /^\/erp(\/[\w\-/]*)?$/.test(path) ? path : '/erp';
  return `${base}?tenant=${encodeURIComponent(workspace.tenantId)}`;
}

type PresenceResult =
  | { readonly ok: true; readonly data: PeoplePresence }
  | { readonly ok: false; readonly status: number };

/** The signed-in member's presence across LinearBits. */
export async function getMyPeoplePresence(): Promise<PresenceResult> {
  const res = await platformFetchResult<unknown>('/api/people/me');
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: parsePeoplePresence(res.data) };
}
