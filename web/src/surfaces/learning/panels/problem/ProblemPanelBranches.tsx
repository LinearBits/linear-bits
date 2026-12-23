import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayersIcon } from 'lucide-react';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { inputFrameCount, type InputFrameCounts } from '@/lib/canvas';
import type { SampleInput } from '../../../../core/types';
import type { ProblemBriefCase } from '@/content/problemBriefs';
import { getTag, type TagKind } from '@/content/tags';
import type { UiTone } from '@linearbits/design/ui/tone';
import {
  useCanvasStatic,
  stepExampleInput,
  Chip,
  difficultyTone,
} from '@/surfaces/collaboration/canvas';
import { ProblemCaseIo, type ProblemCaseIoCase } from './ProblemBriefBody';
import { ProblemTreeBadge, ProblemTreeNode } from './ProblemTree';

export interface ExampleBranch {
  id: string;
  label: string;
  description?: string;
  caseIo?: ProblemBriefCase;
  liveValue?: unknown;
  frameCount: number;
  selectable: boolean;
}

const TAG_CHIP_TONE: Readonly<Record<TagKind, UiTone>> = {
  pattern: 'accent',
  structure: 'good',
  skill: 'default',
  meta: 'muted',
};

export function buildExampleBranches(
  inputs: readonly SampleInput[],
  cases: readonly ProblemBriefCase[],
  inputFrameCounts: InputFrameCounts,
  outputForInput: (value: unknown) => string | undefined,
): ExampleBranch[] {
  if (inputs.length > 0) {
    const liveBranches = inputs.map((inp, i) => {
      const briefCase = cases[i];
      const description = inp.hint?.trim() || briefCase?.note?.trim() || undefined;
      const output = briefCase?.output ?? outputForInput(inp.value);
      const caseIo: ProblemBriefCase = {
        label: `Example ${i + 1}`,
        input: inp.value,
        ...(output !== undefined ? { output } : {}),
        ...(description ? { note: description } : {}),
      };
      return {
        id: inp.id,
        label: inp.label || `Example ${i + 1}`,
        ...(description ? { description } : {}),
        caseIo,
        liveValue: inp.value,
        frameCount: inputFrameCount(inputFrameCounts, inp.id),
        selectable: true,
      };
    });

    const supplementalBranches = cases.slice(inputs.length).map((c, i) => ({
      id: `brief-case-${inputs.length + i}`,
      label: c.label || `Example ${inputs.length + i + 1}`,
      ...(c.note?.trim() ? { description: c.note.trim() } : {}),
      caseIo: c,
      frameCount: 0,
      selectable: false,
    }));

    return [...liveBranches, ...supplementalBranches];
  }

  return cases.map((c, i) => ({
    id: `brief-case-${i}`,
    label: c.label || `Example ${i + 1}`,
    ...(c.note?.trim() ? { description: c.note.trim() } : {}),
    caseIo: c,
    frameCount: 0,
    selectable: false,
  }));
}

function ProblemTags({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return null;
  return (
    <div className="problem-tags" aria-label="Tags">
      {ids.map((id) => {
        const tag = getTag(id);
        return (
          <Chip key={id} icon={null} tone={TAG_CHIP_TONE[tag.kind]} className="problem-tag-chip">
            {tag.label}
          </Chip>
        );
      })}
    </div>
  );
}

function branchToCase(branch: ExampleBranch): ProblemCaseIoCase | null {
  if (branch.caseIo) {
    const note = branch.description?.trim() || branch.caseIo.note?.trim();
    return {
      id: branch.id,
      input: branch.caseIo.input,
      ...(branch.caseIo.output !== undefined ? { output: branch.caseIo.output } : {}),
      ...(branch.caseIo.label ? { label: branch.caseIo.label } : {}),
      ...(note ? { note } : {}),
    };
  }
  if (branch.liveValue != null && branch.liveValue !== '') {
    return { id: branch.id, input: branch.liveValue, label: branch.label };
  }
  return null;
}

export function ExamplesBranch({
  branches,
  depth,
  last,
}: {
  branches: ExampleBranch[];
  depth: number;
  last: boolean;
}) {
  const { inputId, setInputId } = useCanvasStatic();
  const groupRef = useRef<HTMLDivElement>(null);
  const [briefActiveId, setBriefActiveId] = useState(branches[0]?.id);

  useEffect(() => {
    if (!branches.some((b) => b.id === briefActiveId)) {
      setBriefActiveId(branches[0]?.id);
    }
  }, [branches, briefActiveId]);

  const liveActiveId = branches.find((b) => b.selectable && b.id === inputId)?.id;
  const activeBranch = branches.find((b) => b.id === briefActiveId);
  const activeId =
    (activeBranch && !activeBranch.selectable ? briefActiveId : (liveActiveId ?? briefActiveId)) ??
    branches[0]?.id;

  const onSelect = useCallback(
    (branch: ExampleBranch) => {
      setBriefActiveId(branch.id);
      if (branch.selectable) setInputId(branch.id);
    },
    [setInputId],
  );

  useEffect(() => {
    const el = groupRef.current?.closest('[role="tree"]') as HTMLElement | null;
    if (!el || branches.length <= 1) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-examples-canvas]')) return;
      if (e.metaKey || e.ctrlKey || isEditableTarget(target)) return;

      if (e.key >= '1' && e.key <= '9' && !e.altKey) {
        const next = branches[Number(e.key) - 1];
        if (!next) return;
        e.preventDefault();
        onSelect(next);
        return;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.altKey) {
        e.preventDefault();
        const delta = e.key === 'ArrowLeft' ? -1 : 1;
        if (branches.every((b) => b.selectable)) {
          const next = stepExampleInput(branches, inputId, delta);
          if (next) setInputId(next.id);
          return;
        }
        const idx = Math.max(
          0,
          branches.findIndex((b) => b.id === activeId),
        );
        const next = branches[(idx + delta + branches.length) % branches.length];
        if (next) onSelect(next);
      }
    };

    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [activeId, branches, inputId, onSelect, setInputId]);

  const cases = useMemo(
    () => branches.map(branchToCase).filter((entry): entry is ProblemCaseIoCase => entry != null),
    [branches],
  );
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const hasAnyOutput = cases.some((entry) => entry.output !== undefined);
  const hasDetail = cases.length > 0 || !!active?.description;

  if (branches.length === 0 || !hasDetail) return null;

  const activeIdx = activeId ? branches.findIndex((b) => b.id === activeId) : -1;

  return (
    <div ref={groupRef} data-examples-canvas>
      <ProblemTreeNode
        id="examples"
        className="problem-tree-node--examples"
        label="Test Cases"
        depth={depth}
        icon={LayersIcon}
        defaultOpen
        last={last}
        activePath
        badge={
          <ProblemTreeBadge>
            {activeIdx >= 0 ? `${activeIdx + 1} of ${branches.length}` : branches.length}
          </ProblemTreeBadge>
        }
        leaf={
          <div className="problem-tree-example-detail">
            {cases.length > 0 ? (
              <ProblemCaseIo
                cases={cases}
                {...(active?.id ? { selectedId: active.id } : {})}
                onSelectCase={(id) => {
                  const next = branches.find((branch) => branch.id === id);
                  if (next) onSelect(next);
                }}
                showOutputWhenMissing={hasAnyOutput}
              />
            ) : null}
          </div>
        }
      />
    </div>
  );
}

function ProblemMetaRow({
  difficulty,
  summary,
  tags,
}: {
  difficulty: string | undefined;
  summary: string | undefined;
  tags: readonly string[];
}) {
  if (!summary && tags.length === 0 && !difficulty) return null;
  return (
    <div className="problem-tree-meta">
      {difficulty || tags.length > 0 ? (
        <div className="problem-tree-meta__chips">
          {difficulty ? (
            <Chip tone={difficultyTone(difficulty)} icon={null} className="problem-diff-chip">
              {difficulty}
            </Chip>
          ) : null}
          <ProblemTags ids={tags} />
        </div>
      ) : null}
      {summary ? <p className="problem-tree-meta__summary">{summary}</p> : null}
    </div>
  );
}

export function TitleBranch({
  title,
  difficulty,
  summary,
  tags,
  last,
}: {
  title: string;
  difficulty: string | undefined;
  summary: string | undefined;
  tags: readonly string[];
  last: boolean;
}) {
  const leaf =
    summary || tags.length > 0 || difficulty ? (
      <ProblemMetaRow difficulty={difficulty} summary={summary} tags={tags} />
    ) : undefined;
  return (
    <ProblemTreeNode
      id="root"
      className="problem-tree-node--masthead"
      label={<span className="problem-tree-title">{title}</span>}
      depth={0}
      defaultOpen={!!leaf}
      forceOpen={!!leaf}
      last={last}
      activePath
      {...(leaf ? { leaf } : {})}
    />
  );
}
