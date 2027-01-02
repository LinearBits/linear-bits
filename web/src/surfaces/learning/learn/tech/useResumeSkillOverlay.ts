import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import { useMemo, useState } from 'react';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  getResumeRecord,
  listResumeRecords,
  type Resume,
  type ResumeSummary,
} from '@/platform/api/resumesApi';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

interface ResumeSkillMatchEvidence {
  readonly source: 'skills' | 'experience' | 'project' | 'summary';
  readonly role?: string | undefined;
  readonly company?: string | undefined;
  readonly projectName?: string | undefined;
  readonly snippet: string;
}

export interface ResumeSkillMatch {
  readonly skillId: string;
  readonly declaredInSkills: boolean;
  readonly resumeCategory?: string | undefined;
  readonly matchedFrom: readonly string[];
  readonly evidence: readonly ResumeSkillMatchEvidence[];
}

export interface ResumeSkillOverlay {
  readonly signedIn: boolean;
  readonly loading: boolean;
  readonly resumes: readonly ResumeSummary[];
  readonly selectedResumeId: string | null;
  readonly selectedResumeTitle: string | null;
  readonly setSelectedResumeId: (id: string) => void;
  readonly matchedBySkillId: ReadonlyMap<string, ResumeSkillMatch>;
  readonly unmatchedSkills: readonly string[];
}

function normalizeLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[._/\s-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function truncateSnippet(text: string, max = 160): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function buildMatchers(skills: readonly TechSkillDef[]) {
  const byKey = new Map<string, TechSkillDef>();
  const register = (key: string | undefined, skill: TechSkillDef) => {
    if (!key) return;
    const norm = normalizeLookup(key);
    if (norm && !byKey.has(norm)) byKey.set(norm, skill);
    const compact = norm.replace(/\s+/g, '');
    if (compact && !byKey.has(compact)) byKey.set(compact, skill);
  };
  for (const s of skills) {
    register(s.id, s);
    register(s.name, s);
    register(s.lexiconName, s);
    for (const a of s.aliases ?? []) register(a, s);
    for (const a of s.resumeSignals?.atsAliases ?? []) register(a, s);
  }
  const tokens: Array<{ skill: TechSkillDef; re: RegExp }> = [];
  for (const s of skills) {
    const names = [s.name, s.lexiconName, ...(s.aliases ?? [])]
      .map((n) => (n ?? '').trim())
      .filter((n) => n.length >= 2)
      .sort((a, b) => b.length - a.length);
    if (!names.length) continue;
    const pattern = names.map(escapeRegExp).join('|');
    tokens.push({
      skill: s,
      re: new RegExp(`(?<![a-z0-9_])(?:${pattern})(?![a-z0-9_])`, 'i'),
    });
  }
  return { byKey, tokens };
}

function matchResumeToSkills(
  resume: Resume | null,
  skills: readonly TechSkillDef[],
): { matchedBySkillId: Map<string, ResumeSkillMatch>; unmatchedSkills: string[] } {
  if (!resume?.mapping || typeof resume.mapping !== 'object' || skills.length === 0) {
    return { matchedBySkillId: new Map(), unmatchedSkills: [] };
  }
  const { byKey, tokens } = buildMatchers(skills);
  const acc = new Map<
    string,
    {
      declaredInSkills: boolean;
      resumeCategory?: string;
      matchedFrom: Set<string>;
      evidence: ResumeSkillMatchEvidence[];
      evKeys: Set<string>;
    }
  >();
  const unmatched: string[] = [];
  const unmatchedSeen = new Set<string>();

  const ensure = (skillId: string) => {
    let entry = acc.get(skillId);
    if (!entry) {
      entry = {
        declaredInSkills: false,
        matchedFrom: new Set(),
        evidence: [],
        evKeys: new Set(),
      };
      acc.set(skillId, entry);
    }
    return entry;
  };

  const addEvidence = (skillId: string, ev: ResumeSkillMatchEvidence) => {
    const entry = ensure(skillId);
    if (entry.evidence.length >= 5) return;
    const key = `${ev.source}|${ev.role ?? ''}|${ev.company ?? ''}|${ev.projectName ?? ''}|${ev.snippet}`;
    if (entry.evKeys.has(key)) return;
    entry.evKeys.add(key);
    entry.evidence.push(ev);
  };

  const lookup = (raw: string): TechSkillDef | null => {
    const norm = normalizeLookup(raw);
    if (!norm) return null;
    return byKey.get(norm) ?? byKey.get(norm.replace(/\s+/g, '')) ?? null;
  };

  const mapping = resume.mapping;
  for (const s of mapping.skills ?? []) {
    const rawName = (s.name ?? '').trim();
    if (!rawName) continue;
    const hit = lookup(rawName);
    if (hit) {
      const entry = ensure(hit.id);
      entry.declaredInSkills = true;
      if (!entry.resumeCategory && s.category) entry.resumeCategory = s.category;
      entry.matchedFrom.add(rawName);
      addEvidence(hit.id, {
        source: 'skills',
        snippet: s.category ? `Listed under ${s.category}` : 'Listed in Skills section',
      });
    } else if (!unmatchedSeen.has(rawName.toLowerCase())) {
      unmatchedSeen.add(rawName.toLowerCase());
      unmatched.push(rawName);
    }
  }

  const scanText = (text: string, evBase: Omit<ResumeSkillMatchEvidence, 'snippet'>) => {
    const clean = text.trim();
    if (!clean) return;
    const snippet = truncateSnippet(clean);
    for (const { skill, re } of tokens) {
      const m = re.exec(clean);
      if (m) {
        const entry = ensure(skill.id);
        entry.matchedFrom.add(m[0]);
        addEvidence(skill.id, { ...evBase, snippet });
      }
    }
  };

  if (mapping.summary) scanText(mapping.summary, { source: 'summary' });
  for (const exp of mapping.experience ?? []) {
    for (const b of exp.bullets ?? []) {
      scanText(b.text ?? '', {
        source: 'experience',
        role: exp.role,
        company: exp.company,
      });
    }
  }
  for (const proj of mapping.projects ?? []) {
    for (const tag of proj.tags ?? []) {
      const hit = lookup(tag);
      if (hit) {
        const entry = ensure(hit.id);
        entry.declaredInSkills = true;
        entry.matchedFrom.add(tag);
        addEvidence(hit.id, {
          source: 'project',
          projectName: proj.name,
          snippet: proj.role
            ? `${proj.name} — ${truncateSnippet(proj.role)}`
            : `Used in project ${proj.name}`,
        });
      }
    }
    for (const b of proj.bullets ?? []) {
      scanText(b.text ?? '', { source: 'project', projectName: proj.name });
    }
  }

  const out = new Map<string, ResumeSkillMatch>();
  for (const [skillId, val] of acc.entries()) {
    out.set(skillId, {
      skillId,
      declaredInSkills: val.declaredInSkills,
      resumeCategory: val.resumeCategory,
      matchedFrom: [...val.matchedFrom],
      evidence: val.evidence,
    });
  }
  return { matchedBySkillId: out, unmatchedSkills: unmatched };
}

/**
 * Loads the signed-in member's parsed résumés from `/api/resumes` so
 * `/learn/tech` can highlight matching skills, display resume evidence inside
 * Resume Signals & Interview Questions, and filter the Interview Bank.
 */
export function useResumeSkillOverlay(skills: readonly TechSkillDef[]): ResumeSkillOverlay {
  const auth = useAuthOptional();
  const jobsEnabled = useFeatureFlag('jobs');
  const signedIn = Boolean(auth && !auth.isAnonymous && (auth.profile?.id ?? auth.userId));
  const active = signedIn && jobsEnabled;
  const [preferredResumeId, setSelectedResumeId] = useState<string | null>(null);

  const resumesQuery = useMemo(
    () =>
      active
        ? accountQuery<ResumeSummary[]>(['jobs', 'resumes-overlay-list'], async () => {
            const res = await listResumeRecords();
            if (!res.ok || !Array.isArray(res.data)) return [];
            return res.data;
          })
        : null,
    [active],
  );
  const resumesRead = useAccountQuery(resumesQuery, { enabled: active });
  const resumes = useMemo(
    () => (active ? (resumesRead.data ?? []) : []),
    [active, resumesRead.data],
  );

  const selectedResumeId = useMemo(() => {
    if (!active || resumes.length === 0) return null;
    if (preferredResumeId && resumes.some((r) => r.id === preferredResumeId)) {
      return preferredResumeId;
    }
    return resumes[0]!.id;
  }, [active, preferredResumeId, resumes]);

  const detailQuery = useMemo(
    () =>
      active && selectedResumeId
        ? accountQuery<Resume | null>(
            ['jobs', 'resumes-overlay-detail', selectedResumeId],
            async (signal) => {
              const res = await getResumeRecord(selectedResumeId, signal);
              return res.ok && res.data ? res.data : null;
            },
          )
        : null,
    [active, selectedResumeId],
  );
  const detailRead = useAccountQuery(detailQuery, { enabled: Boolean(active && selectedResumeId) });
  const resume = active && selectedResumeId ? (detailRead.data ?? null) : null;
  const loading = Boolean(
    active && (resumesRead.isFetching || (selectedResumeId && detailRead.isFetching)),
  );

  const { matchedBySkillId, unmatchedSkills } = useMemo(
    () => matchResumeToSkills(resume, skills),
    [resume, skills],
  );

  const selectedSummary = resumes.find((r) => r.id === selectedResumeId) ?? null;

  return {
    signedIn,
    loading,
    resumes,
    selectedResumeId,
    selectedResumeTitle: selectedSummary?.title ?? resume?.title ?? null,
    setSelectedResumeId,
    matchedBySkillId,
    unmatchedSkills,
  };
}
