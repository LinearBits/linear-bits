import { useEffect, useRef, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { paidIncidentStanding } from '@/lib/utils/incidentPlaybooks';
import type { TechSkillKind, TechSkillRelationKind } from '@/content/techSkills.data';
import {
  setLiveTechSkills,
  useLiveTechSkills,
  type TechSkillsPayload,
} from '@/content/techSkillsLive';
import { pullTechSkills, type ApiTechSkillCatalog } from '@/platform/api/contentApi';

function webDocsUrl(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function apiToPayload(api: ApiTechSkillCatalog): TechSkillsPayload {
  return {
    categories: api.categories.map((c) => ({
      id: c.id,
      title: c.title,
      summary: c.summary ?? '',
      icon: c.icon ?? '',
    })),
    skills: api.skills.map((s) => ({
      id: s.id,
      name: s.name,
      lexiconName: s.lexiconName ?? '',
      kind: (s.kind || 'skill') as TechSkillKind,
      categoryIds: s.categoryIds ?? [],
      aliases: s.aliases ?? [],
      summary: s.summary,
      description: s.description ?? '',
      whenToUse: s.whenToUse ?? [],
      whenNot: s.whenNot ?? [],
      pitfalls: s.pitfalls ?? [],
      interviewAngles: s.interviewAngles ?? [],
      ...(s.interviewQuestions?.length ? { interviewQuestions: s.interviewQuestions } : {}),
      ...(s.resumeSignals ? { resumeSignals: s.resumeSignals } : {}),
      cheatSheet: s.cheatSheet ?? [],
      docsUrl: webDocsUrl(s.docsUrl),
      usageExamples: s.usageExamples ?? [],
      reviewPoints: s.reviewPoints ?? [],
      productionChecklist: s.productionChecklist ?? [],
      ...(s.scaleProfile ? { scaleProfile: s.scaleProfile } : {}),
      ...(s.incidentPlaybooks?.length ? { incidentPlaybooks: s.incidentPlaybooks } : {}),
      ...(s.courseLinks?.length ? { courseLinks: s.courseLinks } : {}),
      related: (s.related ?? []).map((r) => ({
        toId: r.toId,
        kind: r.kind as TechSkillRelationKind,
      })),
      icon: s.icon ?? '',
    })),
  };
}

/** Loads the catalog; `fresh` skips the shared request. Returns an error message or null. */
async function loadTechSkills(
  fresh: boolean,
  isCurrent: () => boolean,
  runtime: AppRuntime,
): Promise<string | null> {
  const result = await pullTechSkills(fresh ? { fresh } : {});
  if (!isCurrent()) return null;
  const error = !result.ok
    ? (result.error ?? 'Live knowledge base unavailable.')
    : !result.data || !Array.isArray(result.data.skills) || !Array.isArray(result.data.categories)
      ? 'The knowledge base returned an invalid catalog.'
      : null;
  if (error === null && result.ok && result.data) {
    setLiveTechSkills(apiToPayload(result.data), runtime);
  }
  return error;
}

/** Asks again for answers the viewer's plan includes. The page stays up if it fails. */
export function reloadTechSkills(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<string | null> {
  return loadTechSkills(true, () => true, runtime);
}

export function useTechSkillsCatalog({
  viewerScope,
  canProDrills,
  proDrillsLocked,
}: {
  viewerScope: string;
  canProDrills: boolean;
  proDrillsLocked: boolean;
}): {
  payload: TechSkillsPayload;
  catalogError: string | null;
  hydrating: boolean;
} {
  const runtime = useAppRuntime();
  const payload = useLiveTechSkills();
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [hydrating, setHydrating] = useState(true);
  const loadEpoch = useRef(0);
  useEffect(() => {
    const epoch = ++loadEpoch.current;
    setCatalogError(null);
    void loadTechSkills(false, () => loadEpoch.current === epoch, runtime).then((error) => {
      if (loadEpoch.current !== epoch) return;
      setHydrating(false);
      if (error === null) return;
      setLiveTechSkills(null, runtime);
      setCatalogError(error);
    });
    return () => {
      loadEpoch.current += 1;
    };
  }, [runtime]);

  // The catalog on screen can predate a sign-in, an upgrade or a sign-out.
  // One reload per viewer and plan; the drill itself offers another try.
  const reloadedFor = useRef('');
  useEffect(() => {
    if (hydrating || canProDrills === proDrillsLocked) return;
    const standing = paidIncidentStanding(payload.skills);
    if (standing !== (canProDrills ? 'withheld' : 'open')) return;
    const key = `${viewerScope}:${canProDrills ? 'pro' : 'free'}`;
    if (reloadedFor.current === key) return;
    reloadedFor.current = key;
    void reloadTechSkills(runtime);
  }, [canProDrills, hydrating, payload.skills, proDrillsLocked, runtime, viewerScope]);

  return { payload, catalogError, hydrating };
}
