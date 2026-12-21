import type { ResumeMapping as StudioResumeMapping } from '@/lib/resume/types';
import type { ResumeMapping } from './types';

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
