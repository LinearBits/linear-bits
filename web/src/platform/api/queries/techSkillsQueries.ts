import { pullTechSkills, type ApiTechSkillCatalog } from '../contentApi';

export async function readTechSkillsCatalog(fresh: boolean): Promise<ApiTechSkillCatalog> {
  const result = await pullTechSkills(fresh ? { fresh } : {});
  if (!result.ok) throw new Error(result.error ?? 'Live knowledge base unavailable.');
  if (
    !result.data ||
    !Array.isArray(result.data.skills) ||
    !Array.isArray(result.data.categories)
  ) {
    throw new Error('The knowledge base returned an invalid catalog.');
  }
  return result.data;
}
