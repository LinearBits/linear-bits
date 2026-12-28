import { consoleChrome } from '@admin/shell/console';
import { useMemo } from 'react';
import { BookOpenCheckIcon, Clock3Icon, TargetIcon } from 'lucide-react';
import type { ApiContentItem } from '@linearbits/shared/api/types';
import { cn } from '@linearbits/shared/ui/cn';
import { parseLessonBlocks } from './lesson-editor/lessonAdapter';

function parsedBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

export function itemPreviewLines(kind: string, body: unknown): string[] {
  const parsed = parsedBody(body);
  if (kind === 'quiz') {
    if (!parsed || typeof parsed !== 'object') return [];
    const questions = (parsed as { questions?: unknown }).questions;
    if (!Array.isArray(questions)) return [];
    return questions
      .map((question, index) => {
        if (!question || typeof question !== 'object') return '';
        const prompt = (question as { prompt?: unknown }).prompt;
        if (typeof prompt !== 'string' || !prompt.trim()) return '';
        return `Q${index + 1}. ${prompt.trim()}`;
      })
      .filter(Boolean)
      .slice(0, 5);
  }
  if (kind === 'problem') {
    // Parse first: the body arrives as a JSON string, and echoing it raw painted
    // a wall of `{"blocks":[…` under the "Problem preview" heading.
    if (!parsed || typeof parsed !== 'object') return [];
    const summary = (parsed as { summary?: unknown }).summary;
    if (typeof summary === 'string' && summary.trim()) return [summary.trim()];
    const narrative = (parsed as { narrative?: unknown }).narrative;
    if (typeof narrative === 'string' && narrative.trim()) return [narrative.trim().slice(0, 280)];
    return [];
  }
  if (kind !== 'reading') return [];
  return parseLessonBlocks(parsed)
    .flatMap((block): string[] => {
      switch (block.kind) {
        case 'heading':
        case 'prose':
          return [block.text];
        case 'callout':
          return [block.title ? `${block.title}: ${block.text}` : block.text];
        case 'list':
          return block.items;
        case 'steps':
          return block.steps.map((step) =>
            step.title ? `${step.title}: ${step.caption}` : step.caption,
          );
        case 'keyPoints':
          return block.points;
        case 'problemRef':
          return [`Practice: ${block.itemId}`];
        case 'image':
        case 'embed':
          return block.caption ? [block.caption] : [];
        case 'table':
          return block.rows.slice(0, 2).map((row) => row.join(' · '));
        default:
          return [];
      }
    })
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function StudentItemPreview({
  item,
  body,
}: {
  item: Pick<
    ApiContentItem,
    | 'kind'
    | 'title'
    | 'summary'
    | 'curriculumRole'
    | 'requiredForCompletion'
    | 'learningObjectives'
    | 'estimatedMinutes'
    | 'passPct'
  >;
  body: unknown;
}) {
  // Keyed on primitives: the `item` prop is a fresh object on every editor render.
  const lines = useMemo(() => itemPreviewLines(item.kind, body), [item.kind, body]);
  return (
    <section className="overflow-hidden rounded-lg border border-edge bg-panel">
      <div className="border-b border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink3">
          <span>{item.kind === 'quiz' ? 'Checkpoint' : item.kind}</span>
          <span aria-hidden="true">·</span>
          <span>{item.curriculumRole ?? 'core'}</span>
          <span
            className={cn(
              consoleChrome.badge,
              item.requiredForCompletion
                ? 'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
                : 'border-edge text-ink3',
            )}
          >
            {item.requiredForCompletion ? 'Required' : 'Optional'}
          </span>
        </div>
        <h3 className="mt-1.5 text-base font-semibold text-ink">
          {item.title || 'Untitled activity'}
        </h3>
        {item.summary ? <p className="mt-1 text-xs leading-5 text-ink2">{item.summary}</p> : null}
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-ink3">
          <span className="inline-flex items-center gap-1">
            <Clock3Icon className="h-3.5 w-3.5" />
            {item.estimatedMinutes ?? 0} min
          </span>
          {item.kind === 'quiz' ? (
            <span className="inline-flex items-center gap-1">
              <BookOpenCheckIcon className="h-3.5 w-3.5" />
              Pass at {item.passPct ?? 100}%
            </span>
          ) : null}
        </div>
      </div>
      <div className="space-y-3 p-3">
        {(item.learningObjectives?.length ?? 0) > 0 ? (
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <TargetIcon className="h-3.5 w-3.5 text-accent" />
              What you will learn
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-ink2">
              {item.learningObjectives?.map((objective, index) => (
                <li key={`${index}:${objective}`}>{objective}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {lines.length > 0 ? (
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink3">
              {item.kind === 'quiz'
                ? 'Question preview'
                : item.kind === 'problem'
                  ? 'Problem preview'
                  : 'Lesson preview'}
            </p>
            {lines.map((line, index) => (
              <p key={`${index}:${line}`} className="text-xs leading-5 text-ink2">
                {line}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink3">
            {item.kind === 'problem'
              ? 'Problem studio preview — summary and objectives appear above when set.'
              : item.kind === 'quiz'
                ? 'Add quiz questions to preview prompts here.'
                : 'Add content to see the learner-facing preview.'}
          </p>
        )}
      </div>
    </section>
  );
}
