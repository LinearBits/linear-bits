import type { ParseResumeResponse, ResumeMapping } from '@/lib/resume/types';
import { calculateClientAtsScore } from '@/lib/resume/resumeGrade';

const API_BASE = '/api/resume';

const PLAIN_TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.json'];

/** A refusal the server made on purpose; the client fallback must not mask it. */
class ResumeRequestError extends Error {}

function isPlainTextFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type.startsWith('text/plain') ||
    file.type.startsWith('text/markdown') ||
    PLAIN_TEXT_EXTENSIONS.some((ext) => name.endsWith(ext))
  );
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: unknown } };
    const message = body.error?.message;
    if (typeof message === 'string' && message.trim()) {
      return message.charAt(0).toUpperCase() + message.slice(1);
    }
  } catch {
    // non-JSON error body
  }
  return fallback;
}

export async function uploadAndParseResume(
  file: File,
  parserId?: string,
): Promise<ParseResumeResponse> {
  const formData = new FormData();
  formData.append('file', file);
  if (parserId) {
    formData.append('parserId', parserId);
  }

  try {
    const res = await fetch(`${API_BASE}/parse`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(45000),
    });

    if (res.status === 401) {
      throw new ResumeRequestError('Sign in required to upload and analyze your resume.');
    }
    if (res.ok) {
      return (await res.json()) as ParseResumeResponse;
    }
    if (res.status >= 400 && res.status < 500) {
      throw new ResumeRequestError(
        await readErrorMessage(res, 'This resume could not be analyzed.'),
      );
    }
  } catch (err) {
    if (err instanceof ResumeRequestError) {
      throw err;
    }
    console.warn('Backend parse failed, attempting client fallback parse', err);
  }

  if (!isPlainTextFile(file)) {
    throw new Error(
      'Resume analysis is unavailable right now. Try again shortly, or paste the resume text instead.',
    );
  }
  const text = await file.text().catch(() => '');
  return parseClientFallback(text);
}

export async function parseResumeText(
  text: string,
  parserId?: string,
): Promise<ParseResumeResponse> {
  try {
    const res = await fetch(`${API_BASE}/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, parserId }),
      signal: AbortSignal.timeout(45000),
    });

    if (res.status === 401) {
      throw new ResumeRequestError('Sign in required to analyze your resume.');
    }
    if (res.ok) {
      return (await res.json()) as ParseResumeResponse;
    }
    if (res.status >= 400 && res.status < 500) {
      throw new ResumeRequestError(
        await readErrorMessage(res, 'This resume could not be analyzed.'),
      );
    }
  } catch (err) {
    if (err instanceof ResumeRequestError) {
      throw err;
    }
    console.warn('Backend parse text failed, using client fallback', err);
  }

  return parseClientFallback(text);
}

function parseClientFallback(text: string): ParseResumeResponse {
  const start = performance.now();

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  const linkMatches =
    text.match(/\b(?:https?:\/\/|www\.)[^\s<>"']+|(?:linkedin|github|gitlab)\.com\/[^\s<>"']+/gi) ??
    [];

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let name = '';
  for (const line of lines) {
    if (
      !line.includes('@') &&
      !line.includes('http') &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 4
    ) {
      name = line;
      break;
    }
  }

  const commonSkills = [
    'Python',
    'Go',
    'Golang',
    'JavaScript',
    'TypeScript',
    'React',
    'Next.js',
    'PostgreSQL',
    'MySQL',
    'Redis',
    'Docker',
    'Kubernetes',
    'AWS',
    'GCP',
    'GraphQL',
    'Kafka',
    'REST',
    'gRPC',
    'Linux',
    'Git',
    'CI/CD',
    'Distributed Systems',
    'Rust',
    'Terraform',
  ];

  const foundSkills: string[] = [];
  for (const s of commonSkills) {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(text)) {
      foundSkills.push(s);
    }
  }

  const summary = lines.find((l) => l.length > 50 && !l.includes('@')) ?? '';
  const resume: ResumeMapping = {
    contact: {
      name,
      email: emailMatch ? emailMatch[0] : '',
      phone: phoneMatch ? phoneMatch[0] : '',
      location: '',
      links: linkMatches.slice(0, 4),
    },
    summary,
    skills: foundSkills,
    experience: [],
    education: [],
    projects: [],
  };

  const recognizedSections = [
    ...(summary ? ['summary'] : []),
    ...(foundSkills.length > 0 ? ['skills'] : []),
  ];
  const missingFields = [
    ...(name ? [] : ['name']),
    ...(emailMatch ? [] : ['email']),
    ...(phoneMatch ? [] : ['phone']),
    ...(summary ? [] : ['summary']),
    ...(foundSkills.length > 0 ? [] : ['skills']),
    'experience',
    'education',
  ];

  const atsScore = calculateClientAtsScore(resume);
  const durationMs = Math.round(performance.now() - start);

  return {
    resume,
    rawText: text,
    atsScore,
    engineUsed: 'client-offline',
    durationMs,
    diagnostics: {
      confidence: 0.3,
      recognizedSections,
      missingFields,
      limitations:
        'Analyzed offline: only contact details, a summary line, and common skills were detected. Add experience and education in the editor.',
    },
  };
}
