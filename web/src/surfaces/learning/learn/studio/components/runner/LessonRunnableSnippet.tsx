import type { LessonCodeRun } from '@/content/lessons/types';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import { SnippetAnalyzePopover } from '@/surfaces/learning/panels/problem/run-studio/CodeInsightPopover';
import { SnippetRunLauncher } from './SnippetRunLauncher';
import { TypeAlongSnippet } from '../typealong/TypeAlongSnippet';

export interface LessonRunnableSnippetProps {
  code: string;
  lang: string;
  itemId: string;
  curriculumItemId?: string;
  run: LessonCodeRun;
}

export function LessonRunnableSnippet({
  code,
  lang,
  itemId,
  curriculumItemId,
  run: runConfig,
}: LessonRunnableSnippetProps) {
  return (
    <section className="lesson-runner" aria-label={`Runnable ${lang} snippet`}>
      {runConfig.challenge ? (
        <div className="lesson-runner__challenge">
          <div className="lesson-runner__challenge-head">
            <span>Try this</span>
          </div>
          <p>{runConfig.challenge}</p>
        </div>
      ) : null}

      <div className="lesson-runner__code">
        <TypeAlongSnippet
          code={code}
          lang={lang}
          itemId={itemId}
          {...(curriculumItemId != null ? { curriculumItemId } : {})}
          runLauncher={false}
        />
        <div className="tal-snippet__run-dock tal-snippet__run-dock--float">
          <SnippetAnalyzePopover code={code} lang={lang} itemId={itemId} />
          {/* Same split as TypeAlongSnippet: `itemId` is the lesson-block
              persistence key, `gateItemId` is the catalog item the practice gate
              can actually resolve. */}
          <SnippetRunLauncher
            code={code}
            lang={lang}
            itemId={itemId}
            gateItemId={curriculumItemIdForTypeAlong(itemId, curriculumItemId)}
            run={runConfig}
          />
        </div>
      </div>
    </section>
  );
}
