import { getInterviewCompany } from '@/content/interviewCompanies';
import {
  daysUntilInterview,
  normalizeLearningProfile,
  type LearningProfile,
} from '@/surfaces/learning/learn/dashboard/learningInsights';
import { interviewCountdown } from '@/surfaces/learning/learn/dashboard/interviewCountdown';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/** Company and date are both empty — the post-Pro prompt condition. */
export function interviewSetupNeeded(profile: LearningProfile): boolean {
  return profile.targetCompanyId === '' && profile.interviewDate === '';
}

export function formatInterviewDay(iso: string, locale?: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day)
    return null;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

/**
 * Named Pro upgrade lede when the device already has an interview.
 * Empty when neither company nor date is set — callers keep their default.
 */
export function interviewUpgradeLede(profile: LearningProfile | unknown, now = new Date()): string {
  const next = normalizeLearningProfile(profile);
  const company = getInterviewCompany(next.targetCompanyId)?.name;
  const day = formatInterviewDay(next.interviewDate);
  if (company && day && daysUntilInterview(next.interviewDate, now) != null) {
    return `Use hosted verification while you prepare for your ${company} interview on ${day}.`;
  }
  if (company) return `Use hosted verification while you prepare for ${company}.`;
  if (day && daysUntilInterview(next.interviewDate, now) != null) {
    return `Use hosted verification while you prepare for your interview on ${day}.`;
  }
  return '';
}

export function interviewChipLabel(profile: LearningProfile, now = new Date()): string | null {
  const company = getInterviewCompany(profile.targetCompanyId)?.name;
  const days = daysUntilInterview(profile.interviewDate, now);
  const countdown = days != null ? interviewCountdown(days, 'headline') : null;
  if (company && countdown) return `${company} · ${countdown}`;
  if (company) return company;
  if (countdown) return countdown;
  return null;
}

export function isInterviewSetupSkipped(userId: string): boolean {
  const id = userId.trim();
  if (!id) return false;
  return readStorageText(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED(id), null) === '1';
}

export function markInterviewSetupSkipped(userId: string): void {
  const id = userId.trim();
  if (!id) return;
  writeStorageText(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED(id), '1');
}
