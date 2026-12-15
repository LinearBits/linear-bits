/**
 * Analysis engine contracts. Deterministic today; the `AnalysisProvider` seam
 * lets an LLM-backed implementation drop in later with zero UI rework.
 */
import type { QuestionCategory } from '@/platform/api/interviewApi';

/** Learn-local résumé shape for JD-only analysis — no server-backed résumé product. */
export interface ResumeMapping {
  contact: { name: string; email: string; phone: string; location: string; links: string[] };
  summary: string;
  skills: { name: string; category: string; tags: string[]; weight: number }[];
  experience: {
    company: string;
    role: string;
    start: string;
    end: string;
    bullets: { text: string; tags: string[] }[];
  }[];
  projects: { name: string; tags: string[]; bullets: { text: string; tags: string[] }[] }[];
  education: { school: string; degree: string; start: string; end: string; details: string }[];
  certifications: string[];
}

/** Optional skill-match signal; always undefined now that Learn has no job/résumé backend. */
export interface AnalysisMatch {
  matchedSkills?: string[];
  matchedRoleTerms?: string[];
  missingSkills?: string[];
  score?: number;
  skillScore?: number;
  roleScore?: number;
}

/** Everything an analyzer can look at: the parsed résumé, an optional skill match, and the JD. */
export interface AnalysisInput {
  mapping: ResumeMapping;
  match?: AnalysisMatch | null | undefined;
  jobTitle?: string | undefined;
  jobDescription?: string | undefined;
  /** Interview focus areas, used to weight generated questions. */
  focus?: string[] | undefined;
}

export interface InsightItem {
  id: string;
  label: string;
  detail: string;
  /** Where this insight came from (skill name, experience role, "role alignment", …). */
  source?: string;
}

export interface ResumeInsights {
  summary: string;
  topSkills: { name: string; weight: number }[];
  /** Demonstrated strengths worth confirming. */
  strengths: InsightItem[];
  /** Requirements the résumé does not evidence — probe these. */
  gaps: InsightItem[];
  /** Concrete "areas to probe" prompts. */
  probes: InsightItem[];
  /** Notable experience/project highlights to anchor questions on. */
  highlights: InsightItem[];
}

type ExtractedSource = 'experience' | 'skill-gap' | 'project' | 'jd' | 'summary' | 'behavioral';

export interface ExtractedQuestion {
  id: string;
  text: string;
  category: QuestionCategory;
  source: ExtractedSource;
  /** One-line reason this question was generated (shown as a hint). */
  rationale: string;
}

export interface FollowUp {
  id: string;
  text: string;
}

/**
 * Pluggable analysis engine. `getAnalysisProvider()` returns the deterministic
 * default; an LLM provider can register under a new id without touching callers.
 */
export interface AnalysisProvider {
  id: string;
  label: string;
  analyzeResume(input: AnalysisInput): ResumeInsights;
  extractQuestions(input: AnalysisInput): ExtractedQuestion[];
  suggestFollowUps(
    question: { text: string; category: QuestionCategory },
    ctx: { insights?: ResumeInsights | null },
  ): FollowUp[];
}
