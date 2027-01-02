import { isImeComposing } from '@/lib/utils/keyboard';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookOpenIcon,
  CompassIcon,
  GitCompareArrowsIcon,
  LayersIcon,
  MessageSquareTextIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { TECH_COMPARISONS } from '@linearbits/encyclopedia/comparisons';
import { REFERENCE_STACKS } from '@linearbits/encyclopedia/stacks';
import { CAREER_ROADMAPS } from '@linearbits/encyclopedia/roadmaps';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { EncyclopediaHubMode } from './TechHubModeBar';
import { TechSkillIcon } from './TechSkillIcon';

interface PaletteItem {
  id: string;
  group: 'Skills' | 'Interview Questions' | 'Comparisons & Stacks';
  label: string;
  meta: string;
  badge?: string | undefined;
  skillId?: string | undefined;
  onSelect: () => void;
}

export function TechCommandPalette({
  open,
  onClose,
  skills,
  resumeSkillIds,
  onSelectSkill,
  onOpenQuestion,
  onSwitchMode,
}: {
  open: boolean;
  onClose: () => void;
  skills: readonly TechSkillDef[];
  resumeSkillIds: ReadonlySet<string>;
  onSelectSkill: (skillId: string) => void;
  onOpenQuestion: (skillId: string, questionId: string) => void;
  onSwitchMode: (mode: EncyclopediaHubMode) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
  }, [open]);
  useFocusTrap(open, dialogRef, { onEscape: onClose, initialFocusSelector: '.tech-cmdk-input' });

  const results = useMemo<PaletteItem[]>(() => {
    if (!open) return [];
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    // 1. Skills
    const matchedSkills = q
      ? skills.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q) ||
            s.summary.toLowerCase().includes(q) ||
            (s.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
        )
      : [
          ...skills.filter((s) => resumeSkillIds.has(s.id)),
          ...skills.filter((s) => !resumeSkillIds.has(s.id)),
        ];

    for (const s of matchedSkills.slice(0, q ? 10 : 8)) {
      const qCount = s.interviewQuestions?.length ?? s.interviewAngles?.length ?? 0;
      out.push({
        id: `skill:${s.id}`,
        group: 'Skills',
        label: s.name,
        meta: s.summary,
        badge: resumeSkillIds.has(s.id) ? 'On resume' : `${qCount} Qs`,
        skillId: s.id,
        onSelect: () => {
          onSelectSkill(s.id);
          onClose();
        },
      });
    }

    // 2. Interview Questions
    if (q.length >= 2) {
      let added = 0;
      for (const s of skills) {
        if (added >= 10) break;
        for (const iq of s.interviewQuestions ?? []) {
          if (added >= 10) break;
          const hay =
            `${s.name} ${iq.question} ${iq.kind} ${iq.difficulty} ${iq.conciseAnswer}`.toLowerCase();
          if (hay.includes(q)) {
            out.push({
              id: `iq:${s.id}:${iq.id}`,
              group: 'Interview Questions',
              label: iq.question,
              meta: `${s.name} · ${iq.difficulty} · ${iq.kind.replace('_', ' ')}`,
              badge: iq.source === 'curated' ? 'Curated' : undefined,
              onSelect: () => {
                onOpenQuestion(s.id, iq.id);
                onClose();
              },
            });
            added += 1;
          }
        }
      }
    }

    // 3. Comparisons, Stacks & Roadmaps
    const tools: PaletteItem[] = [
      {
        id: 'tool:capacity',
        group: 'Comparisons & Stacks' as const,
        label: 'Back-of-the-Envelope Capacity Estimator',
        meta: 'QPS, storage, hot cache & bandwidth calculator',
        onSelect: () => {
          onSwitchMode('capacity');
          onClose();
        },
      },
      {
        id: 'tool:blueprint',
        group: 'Comparisons & Stacks' as const,
        label: '45-Minute System Design Blueprint Worksheet',
        meta: 'Requirements, CAP trade-offs, API & failure modes',
        onSelect: () => {
          onSwitchMode('blueprint');
          onClose();
        },
      },
      ...TECH_COMPARISONS.map((c) => ({
        id: `cmp:${c.id}`,
        group: 'Comparisons & Stacks' as const,
        label: c.title,
        meta: 'Architecture comparison',
        onSelect: () => {
          onSwitchMode('compare');
          onClose();
        },
      })),
      ...REFERENCE_STACKS.map((st) => ({
        id: `stk:${st.id}`,
        group: 'Comparisons & Stacks' as const,
        label: st.title,
        meta: 'Reference stack',
        onSelect: () => {
          onSwitchMode('stacks');
          onClose();
        },
      })),
      ...CAREER_ROADMAPS.map((rm) => ({
        id: `rm:${rm.id}`,
        group: 'Comparisons & Stacks' as const,
        label: rm.title,
        meta: 'Career roadmap',
        onSelect: () => {
          onSwitchMode('roadmaps');
          onClose();
        },
      })),
    ];

    const matchedTools = q
      ? tools.filter((t) => `${t.label} ${t.meta}`.toLowerCase().includes(q))
      : tools.slice(0, 4);
    out.push(...matchedTools.slice(0, 6));
    return out;
  }, [open, query, skills, resumeSkillIds, onSelectSkill, onOpenQuestion, onSwitchMode, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(0, results.length - 1), i + 1));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (
        event.key === 'Enter' &&
        results[activeIdx] &&
        // Enter on the close button or on a focused result presses that control.
        !(event.target instanceof Element && event.target.closest('button'))
      ) {
        event.preventDefault();
        results[activeIdx]!.onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, results, activeIdx]);

  useEffect(() => {
    if (open)
      document.getElementById(`${listId}-${activeIdx}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIdx, listId, open]);

  if (!open) return null;

  const groups: Array<PaletteItem['group']> = [
    'Skills',
    'Interview Questions',
    'Comparisons & Stacks',
  ];

  return (
    <div
      ref={dialogRef}
      className="tech-cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Search Encyclopedia"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tech-cmdk-dialog">
        <div className="tech-cmdk-input-row">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink3" aria-hidden />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a skill, interview question, comparison, or stack…"
            className="tech-cmdk-input"
            aria-label="Command palette search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results[activeIdx] ? `${listId}-${activeIdx}` : undefined}
          />
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            className="tech-cmdk-close"
            aria-label="Close search"
          >
            <XIcon className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>

        <div id={listId} className="tech-cmdk-list" role="listbox" aria-label="Search results">
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-ink3">
              No skills, interview questions, or playbooks match “{query}”.
            </p>
          ) : (
            groups.map((group) => {
              const items = results
                .map((item, idx) => ({ item, idx }))
                .filter((x) => x.item.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="tech-cmdk-group">
                  <div className="tech-cmdk-group__label">{group}</div>
                  {items.map(({ item, idx }) => (
                    <button
                      tabIndex={-1}
                      id={`${listId}-${idx}`}
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIdx}
                      className={`tech-cmdk-item ${idx === activeIdx ? 'is-active' : ''}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={item.onSelect}
                    >
                      <span className="tech-cmdk-item__icon">
                        {item.skillId ? (
                          <TechSkillIcon skillId={item.skillId} size="xs" />
                        ) : item.group === 'Interview Questions' ? (
                          <MessageSquareTextIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        ) : item.id.startsWith('cmp:') ? (
                          <GitCompareArrowsIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        ) : item.id.startsWith('stk:') ? (
                          <LayersIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        ) : item.id.startsWith('rm:') ? (
                          <CompassIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        ) : (
                          <BookOpenIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-xs font-medium text-ink">
                          {item.label}
                        </span>
                        <span className="block truncate text-2xs text-ink3">{item.meta}</span>
                      </span>
                      {item.badge ? (
                        <span
                          className={`tech-cmdk-badge ${item.badge === 'On resume' || item.badge === 'Curated' ? 'is-accent' : ''}`}
                        >
                          {item.badge === 'Curated' ? (
                            <SparklesIcon className="mr-0.5 inline h-2.5 w-2.5" aria-hidden />
                          ) : null}
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>

        <div className="tech-cmdk-footer">
          <span>
            <kbd>↑↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
