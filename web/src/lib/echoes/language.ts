import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import type { EchoGroup } from './types';

export function echoGroupsForLanguage(
  groups: readonly EchoGroup[],
  language: ProgrammingLanguage,
): EchoGroup[] {
  return groups.flatMap((group) => {
    const members = group.members.filter(
      (member) => normalizeProgrammingLanguage(member.lang) === language,
    );
    if (members.length === 0) return [];
    return [{ ...group, members, size: new Set(members.map((member) => member.problemId)).size }];
  });
}
