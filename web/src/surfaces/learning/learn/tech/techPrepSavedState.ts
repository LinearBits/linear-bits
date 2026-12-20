import {
  saveTechPrepSkillState,
  type TechPrepSkillState,
  type TechPrepStatePayload,
} from '@/platform/api/techPrepApi';
import { techPrepStateQuery } from '@/platform/api/queries/techPrepQueries';
import { readAccountQueryData, setAccountQueryData } from '@/platform/api/query/accountQuery';
import type { TechPrepDeviceCopy } from './techPrepDeviceCopy';

export type SkillPatch = Partial<
  Pick<
    TechPrepSkillState,
    | 'mastery'
    | 'starred'
    | 'flashcardsReviewed'
    | 'incidentsSolved'
    | 'practicedQuestionIds'
    | 'notes'
  >
>;

export function skillWith(
  skillId: string,
  existing: TechPrepSkillState | undefined,
  patch: SkillPatch,
): TechPrepSkillState {
  return {
    skillId,
    mastery: patch.mastery ?? existing?.mastery ?? 'not_started',
    starred: patch.starred ?? existing?.starred ?? false,
    flashcardsReviewed: patch.flashcardsReviewed ?? existing?.flashcardsReviewed ?? 0,
    incidentsSolved: patch.incidentsSolved ?? existing?.incidentsSolved ?? 0,
    practicedQuestionIds: patch.practicedQuestionIds ?? existing?.practicedQuestionIds ?? [],
    notes: patch.notes ?? existing?.notes ?? '',
    updatedAt: new Date().toISOString(),
  };
}

export function sendSkill(skill: TechPrepSkillState) {
  return saveTechPrepSkillState(skill.skillId, {
    mastery: skill.mastery,
    starred: skill.starred,
    flashcardsReviewed: skill.flashcardsReviewed,
    incidentsSolved: skill.incidentsSolved,
    practicedQuestionIds: skill.practicedQuestionIds ?? [],
    notes: skill.notes,
  });
}

/** Changes the loaded account state. Never seeds it: an invented one reads as saved data. */
export function patchSavedState(
  identity: string,
  patch: (saved: TechPrepStatePayload) => TechPrepStatePayload,
): void {
  const query = techPrepStateQuery();
  const saved = readAccountQueryData(query);
  if (saved) setAccountQueryData<TechPrepStatePayload>(identity, query, patch(saved));
}

export function withSkill(
  saved: TechPrepStatePayload,
  skill: TechPrepSkillState,
): TechPrepStatePayload {
  return {
    ...saved,
    skills: [skill, ...saved.skills.filter((row) => row.skillId !== skill.skillId)],
  };
}

export function putSkill(
  copy: TechPrepDeviceCopy,
  skillId: string,
  row: TechPrepSkillState | null,
): TechPrepDeviceCopy {
  const skills = { ...copy.skills };
  if (row) skills[skillId] = row;
  else delete skills[skillId];
  return { ...copy, skills };
}
