import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  FileText,
  Loader2,
  Pin,
  Plus,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import type { ResumeSummary as JobsResumeSummary } from '@/platform/api/resumesApi';
import { listJobsResumes, loadJobsResume } from '@/surfaces/career/resume/lib/jobsResumes';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import { cn } from '@/lib/utils/cn';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import { generateClientExperienceQuestions, SAMPLE_RESUME } from '@/lib/resume/experienceQuestions';
import { uploadAndParseResume } from '@/surfaces/career/resume/lib/resumeApi';
import { calculateClientAtsScore } from '@/lib/resume/resumeGrade';
import {
  useResumeStudioState,
  type ResumeStudioPersistedState,
} from '@/surfaces/career/resume/lib/resumeStore';
import type { ResumeMapping as StudioResumeMapping } from '@/lib/resume/types';
import type { InterviewQuestion } from '@/platform/api/interviewApi';
import { StudioEmpty, StudioSection } from '@/shell/studioPrimitives';
import { useStudioSessionActions, useStudioSessionData } from '../StudioSessionProvider';
import { hostPanel } from '../hostPanel';
import { newId } from '../interviewDomain';
import { useConsoleConfig, useFeatureEnabled } from '../consoleConfig';
import { getAnalysisProvider } from '../analysis/analysisProvider';
import type {
  AnalysisMatch,
  ExtractedQuestion,
  InsightItem,
  ResumeMapping,
} from '../analysis/types';

/**
 * The candidate résumé and JD analysed in one interview. The account's Resume
 * Studio state is the host's own résumé, so writing a candidate's upload there
 * replaced it (and seeded "Mock from résumé" with the candidate). Kept in memory
 * per session instead: nothing about the candidate outlives the tab.
 */
type CandidateResume = Partial<
  Pick<ResumeStudioPersistedState, 'resume' | 'atsScore' | 'questions' | 'targetRole'>
> & { jobDescription?: string };
const candidateResumes = new Map<string, CandidateResume>();
const candidateListeners = new Set<() => void>();
const subscribeCandidateResumes = (l: () => void) => {
  candidateListeners.add(l);
  return () => {
    candidateListeners.delete(l);
  };
};

function useCandidateResume(key: string): [CandidateResume | null, (p: CandidateResume) => void] {
  const value = useSyncExternalStore(
    subscribeCandidateResumes,
    () => candidateResumes.get(key) ?? null,
    () => null,
  );
  const update = useCallback(
    (partial: CandidateResume) => {
      candidateResumes.set(key, { ...candidateResumes.get(key), ...partial });
      candidateListeners.forEach((l) => l());
    },
    [key],
  );
  return [value, update];
}

export function resetCandidateResumesForTests(): void {
  candidateResumes.clear();
}

const EMPTY_MAPPING: ResumeMapping = {
  contact: { name: '', email: '', phone: '', location: '', links: [] },
  summary: '',
  skills: [],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
};

export function toConsoleResumeMapping(source: StudioResumeMapping | null): ResumeMapping {
  if (!source) return EMPTY_MAPPING;
  return {
    contact: {
      name: source.contact?.name ?? '',
      email: source.contact?.email ?? '',
      phone: source.contact?.phone ?? '',
      location: source.contact?.location ?? '',
      links: source.contact?.links ?? [],
    },
    summary: source.summary ?? '',
    skills: (source.skills ?? []).map((name, idx) => ({
      name,
      category: 'Technical',
      tags: [name.toLowerCase()],
      weight: Math.max(0.4, Number((1 - idx * 0.05).toFixed(2))),
    })),
    experience: (source.experience ?? []).map((exp) => ({
      company: exp.company ?? '',
      role: exp.role ?? '',
      start: exp.start ?? '',
      end: exp.current ? 'Present' : (exp.end ?? ''),
      bullets:
        exp.bullets && exp.bullets.length > 0
          ? exp.bullets.map((b) => ({ text: b.text, tags: b.tags ?? [] }))
          : (exp.highlights ?? []).map((text) => ({ text, tags: [] })),
    })),
    projects: (source.projects ?? []).map((proj) => ({
      name: proj.name ?? '',
      tags: proj.technologies ?? [],
      bullets: [
        ...(proj.description ? [{ text: proj.description, tags: proj.technologies ?? [] }] : []),
        ...(proj.bullets ?? []).map((b) => ({ text: b.text, tags: b.tags ?? [] })),
      ],
    })),
    education: (source.education ?? []).map((edu) => ({
      school: edu.school ?? '',
      degree: [edu.degree, edu.field].filter(Boolean).join(' in '),
      start: edu.start ?? '',
      end: edu.end ?? '',
      details: edu.details ?? '',
    })),
    certifications: source.certifications ?? [],
  };
}

export function computeResumeJdMatch(
  source: StudioResumeMapping | null,
  jobTitle: string,
  jobDescription: string,
): AnalysisMatch | undefined {
  if (!source) return undefined;
  const combinedJd = `${jobTitle} ${jobDescription}`.toLowerCase();
  if (!combinedJd.trim()) return undefined;
  const skills = source.skills ?? [];
  const matchedSkills: string[] = [];
  for (const skill of skills) {
    if (combinedJd.includes(skill.toLowerCase())) {
      matchedSkills.push(skill);
    }
  }
  const commonTargets = [
    'Go',
    'Python',
    'Rust',
    'TypeScript',
    'Java',
    'Kafka',
    'PostgreSQL',
    'Redis',
    'Kubernetes',
    'Docker',
    'AWS',
    'gRPC',
    'GraphQL',
    'System Design',
    'Distributed Systems',
  ];
  const resumeLower = new Set(skills.map((s) => s.toLowerCase()));
  const missingSkills: string[] = [];
  for (const target of commonTargets) {
    const lower = target.toLowerCase();
    if (combinedJd.includes(lower) && !resumeLower.has(lower)) {
      missingSkills.push(target);
    }
  }
  const denom = Math.max(1, matchedSkills.length + missingSkills.length);
  const score = Math.round((matchedSkills.length / denom) * 100);
  return {
    matchedSkills,
    missingSkills,
    score,
    skillScore: score,
  };
}

function InsightList({
  title,
  items,
  icon: Icon,
  tone,
  empty,
}: {
  title: string;
  items: InsightItem[];
  icon: typeof Target;
  tone: string;
  empty?: string;
}) {
  if (items.length === 0 && !empty) return null;
  return (
    <StudioSection title={title} defaultOpen>
      {items.length === 0 ? (
        <p className={cn('text-muted-foreground', chromeText.xs)}>{empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((it) => (
            <li key={it.id} className="flex items-start gap-1.5">
              <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', tone)} />
              <span className="min-w-0">
                <span className={cn('block font-medium text-ink', chromeText.sm)}>{it.label}</span>
                <span className={cn('block text-muted-foreground', chromeText.xs)}>
                  {it.detail}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </StudioSection>
  );
}

/**
 * "Use a résumé from Jobs": the viewer's saved Jobs résumés, read through the
 * Learn seam and translated by the shared adapter, so the room analyses the
 * same record the résumé studio edits. Hidden when the list can't be read or
 * is empty; the file upload stays for everything else.
 */
function JobsResumePicker({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  const pickerId = useId();
  const [resumes, setResumes] = useState<JobsResumeSummary[] | null>(null);
  useEffect(() => {
    let alive = true;
    void listJobsResumes().then((list) => {
      if (alive) setResumes(list);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!resumes || resumes.length === 0) return null;
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor={pickerId} className={cn('shrink-0 text-muted-foreground', chromeText.xs)}>
        Use a résumé from Jobs
      </label>
      <select
        id={pickerId}
        value=""
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
        className={cn(
          'min-w-0 flex-1 border border-edge bg-panel px-1.5 py-0.5 text-ink2',
          RADIUS_CTRL,
          chromeText.xs,
        )}
      >
        <option value="">Load saved résumé…</option>
        {resumes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.title}
          </option>
        ))}
      </select>
      <a
        href={`${pagePath('jobs')}/resumes`}
        className={cn('shrink-0 font-medium text-primary hover:underline', chromeText.xs)}
      >
        Manage
      </a>
    </div>
  );
}

/**
 * Résumé & Job-Description Intelligence — connects the Interview Console dock
 * directly to the candidate's saved Resume Studio profile (`/api/resume/*` +
 * `resumeStore`) and analyzes JD-vs-Resume alignment, skill gaps, probes, and
 * experience-grounded questions.
 */
function ResumeAnalysisBody() {
  const auth = useAuthOptional();
  if (
    auth?.loading ||
    auth?.authUnavailable ||
    auth?.isAnonymous ||
    auth?.impersonating ||
    !canOpenResumeStudio(auth?.profile ?? null)
  ) {
    return null;
  }
  return <AdminResumeAnalysisBody />;
}

function AdminResumeAnalysisBody() {
  const enabled = useFeatureEnabled('resumeAnalysis');
  if (!enabled) {
    return (
      <StudioEmpty
        title="JD insights are off"
        description="Turn it on in console settings to see suggested probes and questions."
        icon={FileSearch}
      />
    );
  }
  return <JobDescriptionInsightsContent />;
}

function JobDescriptionInsightsContent() {
  const { questions } = useStudioSessionData();
  const { patch, sessionId } = useStudioSessionActions();
  const config = useConsoleConfig();
  const provider = getAnalysisProvider(config.analysisProviderId);
  const extractionEnabled = useFeatureEnabled('questionExtraction');
  const auth = useAuthOptional();
  const accountScope = auth && !auth.isAnonymous && auth.userId ? auth.userId : 'guest';
  const [studioState] = useResumeStudioState(accountScope);
  const [candidate, updateCandidate] = useCandidateResume(
    `${accountScope}:${sessionId ?? 'local'}`,
  );

  const [jobDescription, setJobDescription] = useState(
    () => candidate?.jobDescription ?? (studioState.jobDescription || ''),
  );
  const [jobTitle, setJobTitle] = useState(
    () => candidate?.targetRole ?? (studioState.targetRole || ''),
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pinnedNotice, setPinnedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jobsAccess = useJobsAccess();

  const activeResume = candidate?.resume ?? studioState.resume;
  const atsScore = candidate?.resume ? (candidate.atsScore ?? null) : studioState.atsScore;
  const resumeQuestions = candidate?.questions ?? studioState.questions;
  const trimmedJd = jobDescription.trim();
  const hasResumeOrJd = Boolean(activeResume || trimmedJd);

  const consoleMapping = useMemo(() => toConsoleResumeMapping(activeResume), [activeResume]);
  const match = useMemo(
    () => computeResumeJdMatch(activeResume, jobTitle, trimmedJd),
    [activeResume, jobTitle, trimmedJd],
  );

  const insights = useMemo(
    () =>
      hasResumeOrJd
        ? provider.analyzeResume({
            mapping: consoleMapping,
            match,
            jobTitle: jobTitle.trim() || undefined,
            jobDescription: trimmedJd || undefined,
          })
        : null,
    [hasResumeOrJd, consoleMapping, match, jobTitle, trimmedJd, provider],
  );

  const extracted = useMemo<ExtractedQuestion[]>(() => {
    if (!hasResumeOrJd || !extractionEnabled) return [];
    const base = provider.extractQuestions({
      mapping: consoleMapping,
      match,
      jobTitle: jobTitle.trim() || undefined,
      jobDescription: trimmedJd || undefined,
    });
    const seen = new Set(base.map((q) => q.text));
    const studioExtra: ExtractedQuestion[] = [];
    for (const q of resumeQuestions) {
      if (seen.has(q.question)) continue;
      seen.add(q.question);
      const cat: InterviewQuestion['category'] =
        q.category === 'system_design'
          ? 'system-design'
          : q.category === 'behavioral' || q.category === 'leadership'
            ? 'behavioral'
            : 'technical';
      studioExtra.push({
        id: q.id,
        text: q.question,
        category: cat,
        source: 'experience',
        rationale: q.rationale || 'Grounded in Resume Studio experience',
      });
    }
    return [...base, ...studioExtra];
  }, [
    hasResumeOrJd,
    extractionEnabled,
    provider,
    consoleMapping,
    match,
    jobTitle,
    trimmedJd,
    resumeQuestions,
  ]);

  const addQuestions = (texts: { text: string; category: InterviewQuestion['category'] }[]) => {
    const existing = new Set(questions.map((q) => q.text));
    const fresh = texts
      .filter((t) => !existing.has(t.text))
      .map((t) => ({ id: newId(), text: t.text, category: t.category, asked: false }));
    if (fresh.length === 0) return;
    patch({ questions: [...questions, ...fresh] }, 0);
  };

  const handleLoadSampleResume = () => {
    setUploadError(null);
    const sampleScore = calculateClientAtsScore(SAMPLE_RESUME);
    const sampleQuestions = generateClientExperienceQuestions(SAMPLE_RESUME, {
      targetRole: jobTitle || studioState.targetRole,
      jobDescription: trimmedJd,
    });
    updateCandidate({ resume: SAMPLE_RESUME, atsScore: sampleScore, questions: sampleQuestions });
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const res = await uploadAndParseResume(file, studioState.selectedParser || 'unified-v1');
      const generated = generateClientExperienceQuestions(res.resume, {
        targetRole: jobTitle || studioState.targetRole,
        jobDescription: trimmedJd,
      });
      updateCandidate({ resume: res.resume, atsScore: res.atsScore, questions: generated });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse resume file');
    } finally {
      setUploading(false);
    }
  };

  const handleUseJobsResume = async (id: string) => {
    setUploading(true);
    setUploadError(null);
    const picked = await loadJobsResume(id);
    setUploading(false);
    if (!picked) {
      setUploadError('Could not open that résumé — try again from Jobs.');
      return;
    }
    const generated = generateClientExperienceQuestions(picked.resume, {
      targetRole: jobTitle || studioState.targetRole,
      jobDescription: trimmedJd,
    });
    updateCandidate({ resume: picked.resume, atsScore: picked.score, questions: generated });
  };

  const handlePinInsightsToBoard = () => {
    const title = activeResume?.contact?.name
      ? `Resume Brief · ${activeResume.contact.name}`
      : `JD Brief · ${jobTitle.trim() || 'Target Role'}`;
    addToIdeaBoard(
      {
        kind: 'app',
        type: 'resume-insights',
        id: activeResume?.contact?.email || 'jd-insights',
        title,
      },
      { open: false },
    );
    setPinnedNotice(true);
  };

  return (
    <div className="interview-resume flex flex-col gap-2">
      {/* Synced Resume Studio Status Strip */}
      <div
        className={cn(
          'flex flex-col gap-1.5 border border-edge bg-secondary px-2.5 py-2',
          RADIUS_SHELL,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={cn('flex items-center gap-1.5 font-semibold text-ink', chromeText.xs)}>
            <FileText className="h-3.5 w-3.5 text-primary" />
            <span>
              {activeResume
                ? `${activeResume.contact?.name || 'Synced Resume'}${
                    atsScore ? ` · Strength ${atsScore.overallScore}/100` : ''
                  }`
                : 'No candidate résumé loaded'}
            </span>
          </span>
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'inline-flex items-center gap-1 border border-edge bg-panel px-2 py-0.5 font-medium text-ink2 hover:text-ink',
                RADIUS_CTRL,
                chromeText.xs,
              )}
            >
              {uploading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Upload className="h-3 w-3" />
              )}
              <span>Upload</span>
            </button>
            {!activeResume && (
              <button
                type="button"
                onClick={handleLoadSampleResume}
                className={cn(
                  'inline-flex items-center gap-1 border border-edge bg-panel px-2 py-0.5 font-medium text-primary hover:bg-primary/10',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              >
                <Sparkles className="h-3 w-3" />
                <span>Sample</span>
              </button>
            )}
          </div>
        </div>
        {activeResume && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <div className="rounded border border-edge bg-panel px-2 py-1">
              <span className={cn('block text-muted-foreground', chromeText.xs)}>Strength</span>
              <span className={cn('font-mono font-bold text-ink', chromeText.xs)}>
                {atsScore ? `${atsScore.overallScore}/100` : 'Calibrated'}
              </span>
            </div>
            <div className="rounded border border-edge bg-panel px-2 py-1">
              <span className={cn('block text-muted-foreground', chromeText.xs)}>
                JD Skill Match
              </span>
              <span className={cn('font-mono font-bold text-ink', chromeText.xs)}>
                {match
                  ? `${match.score ?? 0}% (${match.matchedSkills?.length ?? 0} matched)`
                  : `${activeResume.skills?.length ?? 0} skills`}
              </span>
            </div>
          </div>
        )}
        {activeResume && activeResume.skills?.length > 0 && (
          <p className={cn('text-muted-foreground truncate', chromeText.xs)}>
            Skills: {activeResume.skills.slice(0, 6).join(', ')}
          </p>
        )}
        {jobsAccess ? (
          <JobsResumePicker disabled={uploading} onPick={(id) => void handleUseJobsResume(id)} />
        ) : null}
        {uploadError && (
          <p role="alert" className={cn('text-bad', chromeText.xs)}>
            {uploadError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1">
          <span className={cn('font-medium text-muted-foreground', chromeText.xs)}>
            Target role (optional)
          </span>
          <input
            value={jobTitle}
            onChange={(e) => {
              setJobTitle(e.target.value);
              updateCandidate({ targetRole: e.target.value });
            }}
            placeholder="e.g. Senior Backend Engineer"
            className={cn(
              'w-full border border-edge bg-secondary px-2 py-1 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              RADIUS_CTRL,
              chromeText.sm,
            )}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={cn('font-medium text-muted-foreground', chromeText.xs)}>
            Job description
          </span>
          <textarea
            value={jobDescription}
            onChange={(e) => {
              setJobDescription(e.target.value);
              updateCandidate({ jobDescription: e.target.value });
            }}
            placeholder="Paste the job description to see suggested probes and questions…"
            rows={5}
            className={cn(
              'w-full resize-y border border-edge bg-secondary px-2 py-1.5 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              RADIUS_CTRL,
              chromeText.sm,
            )}
          />
        </label>
      </div>

      {!insights ? (
        <StudioEmpty
          title="Paste a job description"
          description="Drop in a JD or load a résumé to see gaps to probe and suggested questions."
          icon={Target}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            {insights.summary ? (
              <p className={cn('text-ink2 flex-1', chromeText.sm)}>{insights.summary}</p>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handlePinInsightsToBoard}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 border border-edge bg-secondary px-2 py-1 font-medium text-ink2 hover:text-ink',
                RADIUS_CTRL,
                chromeText.xs,
              )}
            >
              <Pin className="h-3 w-3 text-primary" />
              <span>{pinnedNotice ? 'Pinned to board' : 'Pin brief'}</span>
            </button>
          </div>

          <InsightList
            title="Gaps to probe"
            items={insights.gaps}
            icon={AlertTriangle}
            tone="text-warn"
            empty="No obvious gaps surfaced from this JD."
          />
          <InsightList
            title="Areas to probe"
            items={insights.probes}
            icon={Target}
            tone="text-primary"
          />
          <InsightList
            title="Highlights"
            items={insights.highlights}
            icon={Sparkles}
            tone="text-muted-foreground"
          />
          <InsightList
            title="Strengths to confirm"
            items={insights.strengths}
            icon={CheckCircle2}
            tone="text-good"
          />

          {extractionEnabled && extracted.length > 0 ? (
            <StudioSection title={`Generated questions (${extracted.length})`} defaultOpen>
              <div className="mb-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    addQuestions(extracted.map((q) => ({ text: q.text, category: q.category })))
                  }
                  className={cn(
                    'inline-flex items-center gap-1 bg-primary px-2 py-1 font-medium text-primary-foreground',
                    RADIUS_CTRL,
                    chromeText.xs,
                  )}
                >
                  <Plus className="h-3 w-3" /> Add all to bank
                </button>
              </div>
              <ul className="flex flex-col gap-1">
                {extracted.map((q) => (
                  <li
                    key={q.id}
                    className={cn(
                      'flex items-start gap-1.5 border border-edge bg-muted px-2 py-1',
                      RADIUS_SHELL,
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-ink', chromeText.sm)}>{q.text}</span>
                      <span className={cn('block text-muted-foreground', chromeText.xs)}>
                        {q.category} · {q.rationale}
                      </span>
                    </span>
                    <Tooltip label="Add to bank">
                      <button
                        type="button"
                        aria-label={`Add "${q.text}" to bank`}
                        onClick={() => addQuestions([{ text: q.text, category: q.category }])}
                        className={cn(
                          'grid h-6 w-6 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink',
                          RADIUS_CTRL,
                        )}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </StudioSection>
          ) : null}
        </>
      )}
    </div>
  );
}

export const InterviewResumePanelBody = hostPanel('JD insights', ResumeAnalysisBody);
