import authoredExtras from '@linearbits/encyclopedia/skill-extras.json';
import type { TechSkillDef } from './techSkills.data';

type SkillExtras = Pick<TechSkillDef, 'scaleProfile' | 'incidentPlaybooks' | 'courseLinks'>;
const extrasById = authoredExtras as Readonly<Record<string, SkillExtras | undefined>>;

/** Enrich live API skills with authored scale envelopes, incident playbooks, and course bridges. */
export function enrichTechSkillWithAuthoredExtras(skill: TechSkillDef): TechSkillDef {
  const authored = Object.hasOwn(extrasById, skill.id) ? extrasById[skill.id] : undefined;
  if (!authored) return skill;
  return {
    ...skill,
    ...(skill.scaleProfile
      ? {}
      : authored.scaleProfile
        ? { scaleProfile: authored.scaleProfile }
        : {}),
    ...(skill.incidentPlaybooks?.length
      ? {}
      : authored.incidentPlaybooks?.length
        ? { incidentPlaybooks: authored.incidentPlaybooks }
        : {}),
    ...(skill.courseLinks?.length
      ? {}
      : authored.courseLinks?.length
        ? { courseLinks: authored.courseLinks }
        : {}),
  };
}
