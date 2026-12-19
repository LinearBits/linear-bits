import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CircleHelp,
  Code2,
  ListChecks,
  MessageSquareText,
  Network,
  Play,
  Sparkles,
  TableProperties,
  Check,
  Copy,
} from 'lucide-react';
import type { TechSkillDef, TechSkillRelationKind } from '@/content/techSkills.data';
import { createScratch, getMultiScratches } from '@/store/persistence/multiScratchStore';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { TechSkillIcon } from './TechSkillIcon';
import { TechSkillHoverTrigger } from '@/components/shared/TechSkillHoverCard';
import { TechInterviewQuestion, type TheoryDepthMode } from './TechInterviewQuestion';
import {
  TechSkillCourseBridges,
  TechSkillCourseLessons,
  TechSkillIncidentsSection,
} from './TechEncyclopediaTools';
import { stripInlineTicks, toRunnableScratchLang, type TechSkillTabId } from './techPrepModel';
import type { TechPrepController } from './useTechPrepController';
import { useTechCopy } from './TechSkillDrills';

function UsageExample({
  skillId,
  skillName,
  index,
  title,
  lang,
  code,
  note,
}: {
  skillId: string;
  skillName: string;
  index: number;
  title: string;
  lang?: string | undefined;
  code?: string | undefined;
  note?: string | undefined;
}) {
  const { copied, copy } = useTechCopy();
  const scratchLang = toRunnableScratchLang(lang);
  const runInScratch = () => {
    if (!code || !scratchLang) return;
    const tag = `tech:${skillId}:${index}`;
    const existing = getMultiScratches().find((s) => s.tags.includes(tag) && !s.archived);
    if (existing) {
      openQuickScratch({ scratchId: existing.id });
      return;
    }
    const created = createScratch({
      title: `${skillName}: ${title}`,
      type: 'code',
      codeLang: scratchLang,
      content: code,
      tags: ['tech-encyclopedia', skillId, tag],
    });
    openQuickScratch({ scratchId: created.id });
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold text-ink2">{title}</p>
        {lang ? (
          <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs uppercase tracking-wide text-ink3">
            {lang}
          </span>
        ) : null}
        {code && scratchLang ? (
          <button
            type="button"
            onClick={runInScratch}
            className="tech-run-scratch-btn"
            aria-label={`Run ${title} in Scratch`}
          >
            <Play className="h-3 w-3" aria-hidden />
            Run in Scratch
          </button>
        ) : null}
        {code ? (
          <button
            type="button"
            onClick={() => copy(code)}
            className="tech-copy-code"
            aria-label={`Copy ${title} snippet`}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        ) : null}
      </div>
      {code && (
        <pre className="tech-code">
          <code>{code}</code>
        </pre>
      )}
      {note && <p className="mt-1.5 text-xs text-ink3">{stripInlineTicks(note)}</p>}
    </div>
  );
}

export function TechSkillGuideBody({
  skill,
  related,
  controller,
  onNavigate,
  onSelectRelated,
  onOpenTab,
}: {
  skill: TechSkillDef;
  related: readonly { kind: TechSkillRelationKind; target: TechSkillDef }[];
  controller: TechPrepController;
  onNavigate: (href: string) => void;
  onSelectRelated: (id: string) => void;
  onOpenTab: (tab: TechSkillTabId) => void;
}) {
  const [guideTheoryDepth, setGuideTheoryDepth] = useState<TheoryDepthMode>('deep');
  const packIds = useMemo(
    () => new Set(controller.studyPackItems.map((i) => i.id)),
    [controller.studyPackItems],
  );

  return (
    <>
      <p className="tech-skill-detail__lede mt-4">{skill.description || skill.summary}</p>

      {((skill.whenToUse?.length ?? 0) > 0 || (skill.whenNot?.length ?? 0) > 0) && (
        <section id="tech-when" className="tech-skill-section">
          <div className="tech-skill-split">
            {(skill.whenToUse?.length ?? 0) > 0 && (
              <div className="tech-skill-panel tech-skill-panel--good">
                <h3 className="tech-skill-section__title">
                  <Sparkles className="h-4 w-4 text-accent" />
                  When to use
                </h3>
                <ul className="tech-skill-list">
                  {skill.whenToUse!.map((item) => (
                    <li key={item}>
                      <span className="tech-skill-list__dot" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(skill.whenNot?.length ?? 0) > 0 && (
              <div className="tech-skill-panel tech-skill-panel--muted">
                <h3 className="tech-skill-section__title">
                  <CircleHelp className="h-4 w-4 text-ink3" />
                  When not
                </h3>
                <ul className="tech-skill-list">
                  {skill.whenNot!.map((item) => (
                    <li key={item}>
                      <span className="tech-skill-list__dot tech-skill-list__dot--muted" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {(skill.reviewPoints?.length ?? 0) > 0 && (
        <section id="tech-remember" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <ListChecks className="h-4 w-4 text-accent" />
            Points to remember
          </h3>
          <ul className="tech-skill-list">
            {skill.reviewPoints!.map((rp) => (
              <li key={rp.point}>
                <span className="tech-skill-list__dot" />
                <span>
                  <span className="font-medium text-ink">{rp.point}</span>
                  {rp.detail ? <span className="text-ink3"> — {rp.detail}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(skill.pitfalls?.length ?? 0) > 0 && (
        <section id="tech-pitfalls" className="tech-skill-section">
          <div className="tech-skill-panel tech-skill-panel--warn">
            <h3 className="tech-skill-section__title">
              <AlertTriangle className="h-4 w-4 text-warn" />
              Pitfalls
            </h3>
            <ul className="tech-skill-list">
              {skill.pitfalls!.map((p) => (
                <li key={p.title}>
                  <span className="tech-skill-list__dot tech-skill-list__dot--warn" />
                  <span>
                    <span className="font-medium text-ink">{p.title}</span>
                    {p.detail ? <span className="text-ink3"> — {p.detail}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {(skill.interviewAngles?.length ?? 0) > 0 && (
        <section id="tech-interview" className="tech-skill-section">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="tech-skill-section__title !mb-0">
              <MessageSquareText className="h-4 w-4 text-accent" />
              Interview angles
            </h3>
            <div className="flex items-center gap-2">
              <div className="tech-depth-pills" role="group" aria-label="Interview answer depth">
                <button
                  type="button"
                  className={guideTheoryDepth === 'concise' ? 'is-active' : undefined}
                  aria-pressed={guideTheoryDepth === 'concise'}
                  onClick={() => setGuideTheoryDepth('concise')}
                >
                  30s TL;DR
                </button>
                <button
                  type="button"
                  className={guideTheoryDepth === 'deep' ? 'is-active' : undefined}
                  aria-pressed={guideTheoryDepth === 'deep'}
                  onClick={() => setGuideTheoryDepth('deep')}
                >
                  Deep dive
                </button>
              </div>
              <button
                type="button"
                className="tech-header-action is-accent-active"
                onClick={() => onOpenTab('theory')}
              >
                Timed drill →
              </button>
            </div>
          </div>
          <ul className="space-y-2">
            {skill.interviewAngles!.map((a, idx) => {
              const packId = `interview:${skill.id}:${idx}`;
              return (
                <TechInterviewQuestion
                  key={`${skill.id}:${a.prompt}`}
                  prompt={a.prompt}
                  notes={a.notes}
                  depthMode={guideTheoryDepth}
                  inStudyPack={packIds.has(packId)}
                  onToggleStudyPack={() =>
                    controller.toggleStudyPackItem({
                      id: packId,
                      skillId: skill.id,
                      kind: 'interview',
                      label: a.prompt,
                    })
                  }
                />
              );
            })}
          </ul>
        </section>
      )}

      {(skill.cheatSheet?.length ?? 0) > 0 && (
        <section id="tech-cheatsheet" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <TableProperties className="h-4 w-4 text-accent" />
            Cheat sheet
          </h3>
          <dl className="tech-cheatsheet">
            {skill.cheatSheet!.map((row) => (
              <div key={row.term}>
                <dt>{row.term}</dt>
                <dd>{row.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(skill.usageExamples?.length ?? 0) > 0 && (
        <section id="tech-usage" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <Code2 className="h-4 w-4 text-accent" />
            Usage
          </h3>
          <div className="space-y-3">
            {skill.usageExamples!.map((ex, idx) => (
              <UsageExample
                key={ex.title}
                skillId={skill.id}
                skillName={skill.name}
                index={idx}
                title={ex.title}
                lang={ex.lang}
                code={ex.code}
                note={ex.note}
              />
            ))}
          </div>
        </section>
      )}

      {(skill.productionChecklist?.length ?? 0) > 0 && (
        <section id="tech-checklist" className="tech-skill-section">
          <div className="tech-skill-panel tech-skill-panel--good">
            <h3 className="tech-skill-section__title">
              <ListChecks className="h-4 w-4 text-accent" />
              Production readiness checklist
            </h3>
            <ul className="tech-skill-list">
              {skill.productionChecklist!.map((item) => (
                <li key={item}>
                  <span className="tech-skill-list__dot" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <TechSkillIncidentsSection skill={skill} />
      <TechSkillCourseBridges skill={skill} onNavigate={onNavigate} />
      <TechSkillCourseLessons skillId={skill.id} onNavigate={onNavigate} />

      {related.length > 0 && (
        <section id="tech-related" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <Network className="h-4 w-4 text-accent" />
            Related tech
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {related.map(({ kind, target }) => (
              <TechSkillHoverTrigger
                key={`${target.id}:${kind}`}
                skill={target}
                icon={<TechSkillIcon skillId={target.id} lucideName={target.icon} size="xs" />}
                onNavigate={onSelectRelated}
                onOpenQuestions={() => {
                  onSelectRelated(target.id);
                  onOpenTab('theory');
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectRelated(target.id)}
                  className="tech-related-chip"
                >
                  <TechSkillIcon
                    skillId={target.id}
                    lucideName={target.icon}
                    size="xs"
                    className="!h-4 !w-4 !rounded"
                  />
                  {target.name}
                  <span className="text-2xs text-ink3">· {kind.replace('_', ' ')}</span>
                </button>
              </TechSkillHoverTrigger>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
