import { countLabel } from '@/lib/utils/plural';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  FileSearchIcon,
  FileTextIcon,
  Loader2Icon,
  SparklesIcon,
  TargetIcon,
  UploadIcon,
} from 'lucide-react';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import { cn } from '@/lib/utils/cn';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import { generateClientExperienceQuestions, SAMPLE_RESUME } from '@/lib/resume/experienceQuestions';
import { uploadAndParseResume, type ReadResume } from '@/surfaces/career/resume/lib/resumeApi';
import { calculateClientAtsScore } from '@/lib/resume/resumeGrade';
import {
  useResumeStudioState,
  type ResumeStudioPersistedState,
} from '@/surfaces/career/resume/lib/resumeStore';
import type { ResumeMapping as StudioResumeMapping } from '@/lib/resume/types';
import type { InterviewQuestion } from '@/platform/api/interviewApi';
import { StudioEmpty } from '@/shell/studioPrimitives';
import { CandidateResumeSection } from './CandidateResumeSection';
import { ResumeInsightsResults } from './ResumeInsightsResults';
import { useStudioSessionActions, useStudioSessionData } from '../StudioSessionProvider';
import { hostPanel } from '../hostPanel';
import { newId } from '../interviewDomain';
import { useConsoleConfig, useFeatureEnabled } from '../consoleConfig';
import { getAnalysisProvider } from '../analysis/analysisProvider';
import { toConsoleResumeMapping } from '../analysis/consoleResumeMapping';
import type { AnalysisMatch, ExtractedQuestion } from '../analysis/types';

/**
 * The candidate résumé and JD analysed in one interview. The account's Resume
 * Studio state is the host's own résumé, so writing a candidate's upload there
 * replaced it (and seeded "Mock from résumé" with the candidate). Kept in memory
 * per session instead: nothing about the candidate outlives the tab.
 */
type CandidateResume = Partial<
  Pick<ResumeStudioPersistedState, 'resume' | 'atsScore' | 'questions' | 'targetRole'>
> & {
  jobDescription?: string;
  /** The full reading of an upload; the sample has none. */
  reading?: Pick<ReadResume, 'mapping' | 'unplaced'> | undefined;
};
interface CandidateResumeStore {
  resumes: Map<string, CandidateResume>;
  listeners: Set<() => void>;
}

const CANDIDATE_RESUME_TOKEN = createRuntimeToken<CandidateResumeStore>('career/candidate-resumes');

function candidateResumeStoreOf(runtime: AppRuntime): CandidateResumeStore {
  return runtime.get(CANDIDATE_RESUME_TOKEN, (rt) => {
    const store: CandidateResumeStore = { resumes: new Map(), listeners: new Set() };
    rt.onAccountReset(() => {
      store.resumes.clear();
      store.listeners.forEach((l) => l());
    });
    return store;
  });
}

function useCandidateResume(key: string): [CandidateResume | null, (p: CandidateResume) => void] {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (l: () => void) => {
      const { listeners } = candidateResumeStoreOf(runtime);
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    [runtime],
  );
  const read = useCallback(
    () => candidateResumeStoreOf(runtime).resumes.get(key) ?? null,
    [key, runtime],
  );
  const value = useSyncExternalStore(subscribe, read, () => null);
  const update = useCallback(
    (partial: CandidateResume) => {
      const store = candidateResumeStoreOf(runtime);
      store.resumes.set(key, { ...store.resumes.get(key), ...partial });
      store.listeners.forEach((l) => l());
    },
    [key, runtime],
  );
  return [value, update];
}

export function resetCandidateResumesForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const store = candidateResumeStoreOf(runtime);
  store.resumes.clear();
  store.listeners.forEach((l) => l());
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
        icon={FileSearchIcon}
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
    updateCandidate({
      resume: SAMPLE_RESUME,
      reading: undefined,
      atsScore: sampleScore,
      questions: sampleQuestions,
    });
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const res = await uploadAndParseResume(file);
      const generated = generateClientExperienceQuestions(res.resume, {
        targetRole: jobTitle || studioState.targetRole,
        jobDescription: trimmedJd,
      });
      updateCandidate({
        resume: res.resume,
        reading: { mapping: res.mapping, unplaced: res.unplaced ?? [] },
        atsScore: res.atsScore,
        questions: generated,
      });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse resume file');
    } finally {
      setUploading(false);
    }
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
            <FileTextIcon className="h-3.5 w-3.5 text-primary" />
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
              tabIndex={uploading ? -1 : 0}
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
                <Loader2Icon className="h-3 w-3 animate-spin" />
              ) : (
                <UploadIcon className="h-3 w-3" />
              )}
              <span>Upload</span>
            </button>
            {!activeResume && (
              <button
                tabIndex={0}
                type="button"
                onClick={handleLoadSampleResume}
                className={cn(
                  'inline-flex items-center gap-1 border border-edge bg-panel px-2 py-0.5 font-medium text-primary hover:bg-primary/10',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              >
                <SparklesIcon className="h-3 w-3" />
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
                  : countLabel(activeResume.skills?.length ?? 0, 'skill')}
              </span>
            </div>
          </div>
        )}
        {uploadError && (
          <p role="alert" className={cn('text-bad', chromeText.xs)}>
            {uploadError}
          </p>
        )}
      </div>

      {activeResume ? (
        <CandidateResumeSection
          resume={candidate?.reading?.mapping ?? consoleMapping}
          unplaced={candidate?.reading?.unplaced}
          onAddQuestion={(text) => addQuestions([{ text, category: 'technical' }])}
          isAdded={(text) => questions.some((q) => q.text === text)}
        />
      ) : null}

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
          icon={TargetIcon}
        />
      ) : (
        <ResumeInsightsResults
          insights={insights}
          pinnedNotice={pinnedNotice}
          extractionEnabled={extractionEnabled}
          extracted={extracted}
          onPinInsightsToBoard={handlePinInsightsToBoard}
          onAddQuestions={addQuestions}
        />
      )}
    </div>
  );
}

export const InterviewResumePanelBody = hostPanel('JD insights', ResumeAnalysisBody);
