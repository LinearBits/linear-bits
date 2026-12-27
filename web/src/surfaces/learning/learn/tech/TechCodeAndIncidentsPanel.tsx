import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  BookmarkPlusIcon,
  CheckIcon,
  Code2Icon,
  CopyIcon,
  FlameIcon,
  PlayIcon,
  ShieldAlertIcon,
} from 'lucide-react';
import { incidentWithheld } from '@/lib/utils/incidentPlaybooks';
import type { TechSkillDef } from '@/content/techSkills.data';
import { createScratch, getMultiScratches } from '@/store/persistence/multiScratchStore';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { TechSkillCourseBridges, TechSkillCourseLessons } from './TechEncyclopediaTools';
import {
  buildIncidentTriageChoices,
  stripInlineTicks,
  toRunnableScratchLang,
} from './techPrepModel';
import { TechPlanPending, TechProUpgradeBanner } from './TechSkillDrills';
import type { TechPrepController } from './useTechPrepController';
import { reloadTechSkills } from './useTechSkillsCatalog';

export function TechCodeAndIncidentsPanel({
  skill,
  allSkills,
  controller,
  onCopy,
  onNavigate,
}: {
  skill: TechSkillDef;
  allSkills: readonly TechSkillDef[];
  controller: TechPrepController;
  onCopy: (text: string) => Promise<boolean>;
  onNavigate: (href: string) => void;
}) {
  const runtime = useAppRuntime();
  const incidents = skill.incidentPlaybooks ?? [];
  const examples = skill.usageExamples ?? [];

  const { key: copiedIdx, mark: markCopied } = useTimedKey<number>(1500);
  const [selectedRootByIdx, setSelectedRootByIdx] = useState<Record<number, number>>({});
  const [revealedMitigation, setRevealedMitigation] = useState<Record<number, boolean>>({});

  const packIds = useMemo(
    () => new Set(controller.studyPackItems.map((i) => i.id)),
    [controller.studyPackItems],
  );

  const handleRunInScratch = (
    title: string,
    lang: string | undefined,
    code: string,
    idx: number,
  ) => {
    const scratchLang = toRunnableScratchLang(lang);
    if (!scratchLang) return;
    const tag = `tech:${skill.id}:${idx}`;
    const existing = getMultiScratches().find((s) => s.tags.includes(tag) && !s.archived);
    if (existing) {
      openQuickScratch({ scratchId: existing.id }, runtime);
      return;
    }
    const created = createScratch({
      title: `${skill.name}: ${title}`,
      type: 'code',
      codeLang: scratchLang,
      content: code,
      tags: ['tech-encyclopedia', skill.id, tag],
    });
    openQuickScratch({ scratchId: created.id }, runtime);
  };

  const handleChooseIncidentCause = (
    incidentIdx: number,
    optionIdx: number,
    correctIdx: number,
  ) => {
    if (selectedRootByIdx[incidentIdx] !== undefined) return;
    setSelectedRootByIdx((prev) => ({ ...prev, [incidentIdx]: optionIdx }));
    setRevealedMitigation((prev) => ({ ...prev, [incidentIdx]: true }));
    controller.logDrillAttempt({
      skillId: skill.id,
      mode: 'incident',
      score: optionIdx === correctIdx ? 1 : 0,
      total: 1,
      durationSeconds: 30,
    });
  };

  return (
    <div className="space-y-6">
      {examples.length > 0 ? (
        <section className="space-y-3">
          <h3 className="tech-skill-section__title">
            <Code2Icon className="h-4 w-4 text-accent" aria-hidden />
            Runnable usage examples
          </h3>
          {examples.map((ex, idx) => {
            const runnableLang = toRunnableScratchLang(ex.lang);
            return (
              <div key={ex.title} className="tech-code-card">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-ink">{ex.title}</p>
                  {ex.lang ? (
                    <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs uppercase tracking-wide text-ink3">
                      {ex.lang}
                    </span>
                  ) : null}
                  <div className="ml-auto flex items-center gap-1.5">
                    {ex.code && runnableLang ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className="tech-run-scratch-btn"
                        onClick={() => handleRunInScratch(ex.title, ex.lang, ex.code!, idx)}
                      >
                        <PlayIcon className="h-3 w-3" aria-hidden />
                        Run in Scratch
                      </button>
                    ) : null}
                    {ex.code ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className="tech-copy-code"
                        onClick={() => {
                          void onCopy(ex.code!).then((ok) => {
                            if (ok) markCopied(idx);
                          });
                        }}
                      >
                        {copiedIdx === idx ? (
                          <CheckIcon className="h-3 w-3" />
                        ) : (
                          <CopyIcon className="h-3 w-3" />
                        )}
                        {copiedIdx === idx ? 'Copied' : 'Copy'}
                      </button>
                    ) : null}
                  </div>
                </div>
                {ex.code ? (
                  <pre className="tech-code">
                    <code>{ex.code}</code>
                  </pre>
                ) : null}
                {ex.note ? (
                  <p className="mt-1.5 text-xs text-ink3">{stripInlineTicks(ex.note)}</p>
                ) : null}
              </div>
            );
          })}
        </section>
      ) : null}

      {incidents.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="tech-skill-section__title">
              <ShieldAlertIcon className="h-4 w-4 text-warn" aria-hidden />
              Interactive incident triage drills
            </h3>
            <span className="text-2xs text-ink3">
              Diagnose real production symptoms before revealing the mitigation runbook.
            </span>
          </div>

          {incidents.map((incident, idx) => {
            const locked = idx > 0 && controller.proDrillsLocked;
            const pending = idx > 0 && !locked && !controller.canProDrills;
            const choices = buildIncidentTriageChoices(skill, idx, allSkills);
            const picked = selectedRootByIdx[idx];
            const packId = `incident:${skill.id}:${idx}`;
            const inPack = packIds.has(packId);

            return (
              <div key={incident.symptom} className="tech-incident-drill">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-ink">
                    <FlameIcon className="mr-1 inline h-3.5 w-3.5 text-warn" aria-hidden />
                    Alert #{idx + 1}: {incident.symptom}
                  </p>
                  <button
                    tabIndex={0}
                    type="button"
                    className={`tech-pack-chip ${inPack ? 'is-added' : ''}`}
                    aria-pressed={inPack}
                    onClick={() =>
                      controller.toggleStudyPackItem({
                        id: packId,
                        skillId: skill.id,
                        kind: 'incident',
                        label: incident.symptom,
                      })
                    }
                  >
                    {inPack ? (
                      <CheckIcon className="h-3 w-3" />
                    ) : (
                      <BookmarkPlusIcon className="h-3 w-3" />
                    )}
                    {inPack ? 'In pack' : '+ Pack'}
                  </button>
                </div>

                {locked ? (
                  <div className="mt-3">
                    <TechProUpgradeBanner
                      title="Unlock full interactive incident triage drills"
                      detail="Practice diagnosing root causes and immediate mitigations across every production playbook."
                      signedIn={controller.signedIn}
                    />
                  </div>
                ) : pending ? (
                  <TechPlanPending controller={controller} />
                ) : incidentWithheld(incident) ? (
                  <p role="status" className="mt-3 text-xs text-ink3">
                    This answer hasn&apos;t loaded.{' '}
                    <button
                      tabIndex={0}
                      type="button"
                      className="font-semibold text-accent hover:underline"
                      onClick={() => void reloadTechSkills(runtime)}
                    >
                      Try again
                    </button>
                  </p>
                ) : choices ? (
                  <div className="mt-2.5 space-y-2">
                    <p className="text-2xs font-medium uppercase tracking-wide text-ink3">
                      Identify the most likely root cause:
                    </p>
                    <div className="grid gap-1.5">
                      {choices.options.map((option, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isCorrect = optIdx === choices.correctIndex;
                        let tone = '';
                        if (picked !== undefined) {
                          if (isCorrect) tone = 'is-correct';
                          else if (isPicked) tone = 'is-wrong';
                        }
                        return (
                          <button
                            tabIndex={picked !== undefined ? -1 : 0}
                            key={`${incident.symptom}:${optIdx}`}
                            type="button"
                            disabled={picked !== undefined}
                            className={`tech-quiz-option tech-quiz-option--compact ${tone}`}
                            onClick={() =>
                              handleChooseIncidentCause(idx, optIdx, choices.correctIndex)
                            }
                          >
                            <span className="tech-quiz-option__text">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                    {revealedMitigation[idx] ? (
                      <div role="status" className="tech-rubric-reveal mt-2">
                        <p className="text-xs font-semibold text-ink">
                          {picked === choices.correctIndex ? 'Correct.' : 'Not the root cause.'}
                        </p>
                        <p className="text-xs text-ink2">
                          <span className="font-semibold text-ink">Root cause: </span>
                          {incident.rootCause}
                        </p>
                        <p className="mt-1 text-xs text-ink2">
                          <span className="font-semibold text-good">Immediate mitigation: </span>
                          {incident.mitigation}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-ink2">
                    <p>
                      <span className="font-semibold text-ink">Root cause: </span>
                      {incident.rootCause}
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold text-good">Immediate mitigation: </span>
                      {incident.mitigation}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : null}

      <TechSkillCourseBridges skill={skill} onNavigate={onNavigate} />
      <TechSkillCourseLessons skillId={skill.id} onNavigate={onNavigate} />
    </div>
  );
}
