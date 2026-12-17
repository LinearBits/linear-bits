import { problemContentIdForItem } from '@/content/catalog';
import type { Item } from '@/content/types';
import { briefFor, type ProblemBrief } from '@/content/problemBriefs';
import { preloadPublicProblemBrief } from '@/content/loadProblemBrief';
import { stripInlineMarkdown } from '@/lib/utils/stripInlineMarkdown';
import { escapePlanPrintHtml, planPrintStatusDocument } from './planPrintHtml';
import { writePlanPrintDocument } from './planPrintDocument';
import type { PlanPrintPreview } from './planPrintPreview';
import { loadPlugin } from '@/core/registry';
import {
  isPrimaryChainVariant,
  solutionCodeVariants,
  type CodeVariant,
} from '@/domain/learn/codeVariants';
import { pullContentProblem, pullProblemSolutions } from '@/platform/api/contentApi';
import {
  filterRunnerVerifiedVariants,
  runnerVariantSupportReady,
} from '@/lib/run/verifiedLanguages';

export type PlanPrintKind = 'plan' | 'problems' | 'cheat-sheet';

export interface PlanPrintSource {
  title: string;
  notes?: string;
  items: readonly Item[];
  /**
   * Steps this viewer may not read (a plan keeps its locked steps). Their
   * statement, approach and complexity are bundled, so the print has to
   * withhold them itself: they print as a title-only page.
   */
  withheldIds?: ReadonlySet<string>;
}

export interface PrintablePlanProblem {
  item: Item;
  brief: ProblemBrief;
  code?: CodeVariant;
  timeComplexity?: string;
  spaceComplexity?: string;
  withheld?: boolean;
}

const WITHHELD_BRIEF: ProblemBrief = {
  statements: [],
  points: [],
  cases: [],
  runnerCases: [],
};

export interface PrintablePlan {
  title: string;
  notes?: string;
  problems: PrintablePlanProblem[];
}

const HOUR_RITUAL = [
  ['05m', 'Parse the prompt and name the invariant.'],
  ['30m', 'Implement from a blank editor without hints.'],
  ['10m', 'Test edge cases and state the complexity.'],
  ['10m', 'Explain the tradeoff aloud, then simplify.'],
  ['05m', 'Write one recall cue before you move on.'],
] as const;

function readableTag(tag: string): string {
  return tag.replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return clip(value);
  if (value === undefined) return '';
  try {
    return clip(JSON.stringify(value, null, 2));
  } catch {
    return clip(String(value));
  }
}

function clip(value: string): string {
  return value.length > 700 ? `${value.slice(0, 700)}…` : value;
}

export { escapePlanPrintHtml };

async function prepareProblem(item: Item): Promise<PrintablePlanProblem> {
  const problemId = problemContentIdForItem(item);
  const [pluginResult, solutionsResult, contentResult] = await Promise.allSettled([
    loadPlugin(problemId),
    pullProblemSolutions(problemId, item.id),
    pullContentProblem(problemId, item.id),
    // Sharded runner support: the filter below default-denies until it loads.
    runnerVariantSupportReady(item.id),
    // briefFor reads only public-brief shards already in memory.
    preloadPublicProblemBrief(item),
  ]);
  const plugin = pluginResult.status === 'fulfilled' ? pluginResult.value : undefined;
  const solutionsView =
    solutionsResult.status === 'fulfilled' && solutionsResult.value.ok
      ? solutionsResult.value.data
      : null;
  const content = contentResult.status === 'fulfilled' ? contentResult.value : null;
  const variants =
    solutionsView && !solutionsView.locked
      ? filterRunnerVerifiedVariants(item.id, solutionCodeVariants(solutionsView.solutions ?? []))
      : [];
  const code = variants.find(isPrimaryChainVariant) ?? variants[0];
  const timeComplexity = content?.timeComplexity ?? plugin?.meta.timeComplexity;
  const spaceComplexity = content?.spaceComplexity ?? plugin?.meta.spaceComplexity;

  return {
    item,
    brief: briefFor(item, plugin?.inputs ?? []),
    ...(code ? { code } : {}),
    ...(timeComplexity ? { timeComplexity } : {}),
    ...(spaceComplexity ? { spaceComplexity } : {}),
  };
}

/** Resolve the same server-gated solution data Code Studio uses. */
export async function preparePlanPrint(source: PlanPrintSource): Promise<PrintablePlan> {
  return {
    title: source.title,
    ...(source.notes?.trim() ? { notes: source.notes.trim() } : {}),
    problems: await Promise.all(
      source.items.map((item) =>
        source.withheldIds?.has(item.id)
          ? Promise.resolve({ item, brief: WITHHELD_BRIEF, withheld: true })
          : prepareProblem(item),
      ),
    ),
  };
}

function withheldProblemMarkup(
  problem: PrintablePlanProblem,
  variant: 'practice' | 'cheat',
  sessionLine: string,
): string {
  return `<article class="problem problem--${variant}">
    <div class="session-line">${sessionLine}</div>
    <div class="problem-heading">
      <h2>${escapePlanPrintHtml(problem.item.title)}</h2>
      ${difficultyMarkup(problem.item.difficulty)}
    </div>
    ${tagsMarkup(problem.item)}
    <p class="code-unavailable">This step is locked for your account. Unlock it in LinearBits to print its prompt and solution notes.</p>
  </article>`;
}

function plain(value: string | undefined): string {
  // Brief text may carry inline markdown (`**Serialize**:`); print it plain.
  const text = stripInlineMarkdown(value?.trim() ?? '');
  return text ? escapePlanPrintHtml(text) : '';
}

function paragraph(value: string | undefined, className?: string): string {
  const text = plain(value);
  if (!text) return '';
  return className ? `<p class="${className}">${text}</p>` : `<p>${text}</p>`;
}

function tagsMarkup(item: Item): string {
  const tags = item.tags.slice(0, 4).map(readableTag);
  return tags.length
    ? `<span class="tags">${tags.map((tag) => `<span>${escapePlanPrintHtml(tag)}</span>`).join('')}</span>`
    : '';
}

function examplesMarkup(brief: ProblemBrief): string {
  const cases = brief.cases.slice(0, 3);
  if (!cases.length) return '';
  const extra = brief.cases.length - cases.length;
  return `<section class="examples">
    <p class="label">Examples</p>
    ${cases
      .map(
        (example) => `<div class="example">
          <strong>${escapePlanPrintHtml(example.label)}</strong>
          <pre><b>Input</b> ${escapePlanPrintHtml(formatValue(example.input))}${example.output !== undefined ? `\n<b>Output</b> ${escapePlanPrintHtml(formatValue(example.output))}` : ''}</pre>
          ${example.note ? `<p>${escapePlanPrintHtml(example.note)}</p>` : ''}
        </div>`,
      )
      .join('')}
    ${extra > 0 ? `<p class="more-examples">${extra} more ${extra === 1 ? 'example is' : 'examples are'} in LinearBits.</p>` : ''}
  </section>`;
}

function constraintsMarkup(brief: ProblemBrief): string {
  const constraints = (brief.constraints ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (!constraints.length) return '';
  return `<section class="constraints"><p class="label">Constraints</p><ul>${constraints
    .map((item) => `<li>${escapePlanPrintHtml(item)}</li>`)
    .join('')}</ul></section>`;
}

function ritualMarkup(): string {
  return `<section class="ritual">
    <p class="label">60-minute study rhythm</p>
    <ol>${HOUR_RITUAL.map(
      ([time, step], index) =>
        `<li><span class="step">${String(index + 1).padStart(2, '0')}</span><strong>${time}</strong><span>${step}</span></li>`,
    ).join('')}</ol>
  </section>`;
}

function printedOn(now = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);
}

function hoursLabel(count: number): string {
  return count === 1 ? '1 hour' : `${count} hours`;
}

/** Difficulty is learner content, so it may only become a class token. */
function difficultyMarkup(value: string | undefined, extraClass = ''): string {
  const label = value?.trim() || 'Practice';
  const token = label.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'unknown';
  const classes = ['difficulty', `difficulty--${token}`, extraClass].filter(Boolean).join(' ');
  return `<span class="${classes}">${escapePlanPrintHtml(label)}</span>`;
}

function studyPlanMarkup(plan: PrintablePlan): string {
  const weeks = Array.from({ length: Math.ceil(plan.problems.length / 5) }, (_, index) =>
    plan.problems.slice(index * 5, index * 5 + 5),
  );
  return `<section class="study-plan">
    ${weeks
      .map(
        (week, weekIndex) => `<section class="week">
          <div class="week-heading"><span>Week ${weekIndex + 1}</span><span>${week.length} × 60-minute sessions</span></div>
          <ol>${week
            .map((problem, index) => {
              const tags =
                problem.item.tags.slice(0, 3).map(readableTag).join(' · ') || 'Algorithm practice';
              return `<li>
                <span class="check" aria-hidden="true"></span>
                <span class="session">${String(weekIndex * 5 + index + 1).padStart(2, '0')}</span>
                <span class="plan-problem"><strong>${escapePlanPrintHtml(problem.item.title)}</strong><small>${escapePlanPrintHtml(tags)}</small></span>
                ${difficultyMarkup(problem.item.difficulty, 'plan-difficulty')}
                <span class="when"><span>Date</span><i></i></span>
              </li>`;
            })
            .join('')}</ol>
          <p class="mock"><span class="check" aria-hidden="true"></span><span>Optional timed mock: choose up to four problems from this week and complete them in 70 minutes. Review only after you submit.</span></p>
        </section>`,
      )
      .join('')}
  </section>`;
}

function practiceProblemMarkup(
  problem: PrintablePlanProblem,
  index: number,
  total: number,
): string {
  const { item, brief } = problem;
  const sessionLine = `<span>Session ${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}</span><span>60 minutes</span>`;
  if (problem.withheld) return withheldProblemMarkup(problem, 'practice', sessionLine);
  const briefCopy = [paragraph(brief.statements[0]), paragraph(brief.statements[1])]
    .filter(Boolean)
    .join('');
  return `<article class="problem problem--practice">
    <div class="session-line">${sessionLine}</div>
    <div class="problem-heading">
      <h2>${escapePlanPrintHtml(item.title)}</h2>
      ${difficultyMarkup(item.difficulty)}
    </div>
    ${tagsMarkup(item)}
    ${briefCopy ? `<div class="brief">${briefCopy}</div>` : ''}
    ${constraintsMarkup(brief)}
    ${examplesMarkup(brief)}
    <section class="workpad">
      <p class="label">Your approach</p>
      <div class="fields">
        <div><span>Invariant / data structure</span><i></i></div>
        <div><span>Complexity</span><i></i></div>
        <div><span>Edge cases</span><i></i></div>
      </div>
      <div class="writing-lines" aria-hidden="true">${Array.from({ length: 12 }, () => '<i></i>').join('')}</div>
    </section>
    <p class="footer-cue">Hold the solution key until the final 15 minutes. If you peek, rewrite it once from memory.</p>
  </article>`;
}

function complexityMarkup(problem: PrintablePlanProblem): string {
  if (!problem.timeComplexity && !problem.spaceComplexity) return '';
  return `<div class="complexity">
    ${problem.timeComplexity ? `<span><b>Time</b>${escapePlanPrintHtml(problem.timeComplexity)}</span>` : ''}
    ${problem.spaceComplexity ? `<span><b>Space</b>${escapePlanPrintHtml(problem.spaceComplexity)}</span>` : ''}
  </div>`;
}

function cheatSheetProblemMarkup(problem: PrintablePlanProblem, index: number): string {
  if (problem.withheld) {
    return withheldProblemMarkup(
      problem,
      'cheat',
      `<span>Key ${String(index + 1).padStart(2, '0')}</span>`,
    );
  }
  const { item, brief, code } = problem;
  const cues = [
    brief.pattern ? ['Pattern', brief.pattern] : null,
    brief.recipe ? ['Remember', brief.recipe] : null,
    brief.pitfall ? ['Watch out', brief.pitfall] : null,
  ].filter((cue): cue is [string, string] => cue != null);
  return `<article class="problem problem--cheat">
    <div class="session-line"><span>Key ${String(index + 1).padStart(2, '0')}</span></div>
    <div class="problem-heading">
      <h2>${escapePlanPrintHtml(item.title)}</h2>
      ${difficultyMarkup(item.difficulty)}
    </div>
    ${tagsMarkup(item)}
    ${paragraph(brief.statements[0], 'solution-stem')}
    ${
      cues.length
        ? `<dl class="cues">${cues.map(([label, text]) => `<div><dt>${escapePlanPrintHtml(label)}</dt><dd>${plain(text)}</dd></div>`).join('')}</dl>`
        : paragraph(brief.statements[1], 'fallback-cue')
    }
    ${brief.equation?.trim() ? `<p class="equation"><b>Relation</b>${escapePlanPrintHtml(brief.equation.trim())}</p>` : ''}
    ${complexityMarkup(problem)}
    ${
      code
        ? `<section class="reference-code"><p class="label">Reference implementation${code.lang ? ` · ${escapePlanPrintHtml(code.lang)}` : ''}</p><pre><code>${escapePlanPrintHtml(code.text)}</code></pre></section>`
        : '<p class="code-unavailable">Reference implementation is unavailable offline. Open this problem in LinearBits for the guided code walkthrough.</p>'
    }
  </article>`;
}

function printStyles(): string {
  return `<style>
    @page { size: letter; margin: 0.62in 0.64in 0.68in; }
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    html { background: #e8eef5; }
    body { margin: 0; color: #1a2332; background: transparent; font-family: "Segoe UI", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif; font-size: 10.5pt; line-height: 1.45; }
    h1, h2, p { margin: 0; }
    .sheet { width: min(8.5in, calc(100% - 28px)); margin: 22px auto 48px; padding: 0.58in 0.62in 0.66in; background: #fff; border-top: 4px solid #2436b0; box-shadow: 0 1px 0 rgba(23,32,51,.04), 0 22px 56px rgba(23,32,51,.12); }
    .screen-only { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: flex-end; gap: 12px; width: 100%; margin: 0; padding: 10px max(14px, calc((100% - 8.5in) / 2)); background: #e8eef5; }
    .screen-only::before { content: "Paper study kit"; margin-right: auto; color: #5c6b82; font-size: 8.5pt; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
    .screen-only button { border: 0; border-radius: 8px; padding: 9px 14px; background: #2436b0; color: #fff; font: inherit; font-size: 10pt; font-weight: 700; cursor: pointer; }
    .mast { display: flex; align-items: center; gap: 8px; color: #5c6b82; font-size: 8.5pt; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
    .mark { display: grid; width: 18px; height: 18px; place-items: center; border-radius: 4px; background: #2436b0; color: #fff; font-size: 8px; font-weight: 800; letter-spacing: 0; text-transform: none; }
    .kind { margin-left: auto; color: #2436b0; }
    .cover { padding-bottom: 16px; border-bottom: 1px solid #d5deea; }
    .cover h1 { margin-top: 10px; font-family: "Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif; font-size: 28pt; font-weight: 600; letter-spacing: -.035em; line-height: 1.02; }
    .subtitle { margin-top: 8px; max-width: 38rem; color: #3d4b63; font-size: 11pt; line-height: 1.45; }
    .facts { display: grid; grid-template-columns: repeat(3, max-content); gap: 22px; margin: 16px 0 0; }
    .facts div { display: grid; gap: 1px; }
    .facts dt { color: #5c6b82; font-size: 8pt; font-weight: 750; letter-spacing: .07em; text-transform: uppercase; }
    .facts dd { margin: 0; color: #1a2332; font-variant-numeric: tabular-nums; font-weight: 650; }
    .plan-note { margin-top: 14px; padding: 10px 12px; border-left: 3px solid #2436b0; background: #f4f7fb; }
    .plan-note p { margin-top: 4px; color: #3d4b63; white-space: pre-wrap; }
    .label, .session-line > span:not(.tags) { color: #5c6b82; font-size: 8.5pt; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
    .session-line { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: #5c6b82; }
    .ritual { margin-top: 18px; break-inside: avoid; }
    .ritual ol { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; list-style: none; padding: 10px 0 0; margin: 0; border-top: 1px solid #d5deea; }
    .ritual li { display: grid; gap: 2px; color: #3d4b63; font-size: 8.4pt; line-height: 1.35; }
    .ritual .step { color: #8b98ad; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8pt; }
    .ritual strong { color: #2436b0; font-variant-numeric: tabular-nums; }
    .study-plan { display: grid; gap: 22px; margin-top: 20px; }
    .week { break-inside: avoid; }
    .week-heading { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 6px; border-bottom: 1.5px solid #1a2332; color: #2436b0; font-size: 9pt; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; }
    .week ol { display: grid; list-style: none; padding: 0; margin: 0; }
    .week li { display: grid; grid-template-columns: 15px 28px minmax(0, 1fr) auto 4.6rem; align-items: center; gap: 8px; min-height: 34px; padding: 7px 0; border-bottom: 1px solid #e4ebf3; }
    .check { width: 12px; height: 12px; border: 1.5px solid #6d7c93; border-radius: 2px; }
    .session { color: #5c6b82; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.5pt; }
    .plan-problem { display: grid; gap: 1px; min-width: 0; }
    .plan-problem strong { color: #1a2332; font-size: 10.5pt; }
    .plan-problem small { overflow: hidden; color: #5c6b82; font-size: 8pt; text-overflow: ellipsis; white-space: nowrap; }
    .plan-difficulty, .difficulty { border: 1px solid #d5deea; border-radius: 999px; padding: 1px 7px; color: #3d4b63; font-size: 8pt; font-weight: 700; }
    .difficulty--easy { color: #0f6b45; border-color: #9ed4b8; background: #f1faf5; }
    .difficulty--medium { color: #9a4d0a; border-color: #f0c48a; background: #fff8ee; }
    .difficulty--hard { color: #a61e36; border-color: #f3b3be; background: #fff4f6; }
    .when { display: grid; gap: 2px; min-width: 4.6rem; color: #8b98ad; font-size: 7.5pt; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
    .when i { display: block; height: 14px; border-bottom: 1px solid #6d7c93; }
    .mock { display: grid; grid-template-columns: 15px minmax(0, 1fr); gap: 8px; align-items: start; margin: 10px 0 0; padding: 8px 0 0; color: #3d4b63; font-size: 9pt; }
    .problem--practice { display: flex; flex-direction: column; margin-top: 28px; padding-top: 16px; border-top: 1px solid #d5deea; }
    .problem--cheat { padding: 16px 0 18px; border-bottom: 1px solid #d5deea; break-inside: avoid; }
    .problem-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 6px; }
    .problem-heading h2 { max-width: 86%; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 20pt; font-weight: 600; letter-spacing: -.03em; line-height: 1.12; }
    .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
    .tags span { border-radius: 999px; padding: 1px 7px; background: #eef2f8; color: #3d4b63; font-size: 8pt; font-weight: 650; }
    .brief { display: grid; gap: 8px; margin-top: 14px; color: #1a2332; font-size: 11pt; line-height: 1.5; }
    .constraints { margin-top: 14px; }
    .constraints ul { margin: 6px 0 0; padding-left: 1.1rem; color: #3d4b63; }
    .constraints li + li { margin-top: 2px; }
    .examples { margin-top: 14px; }
    .example { margin-top: 8px; padding: 8px 10px 9px; border: 1px solid #d5deea; border-radius: 2px; break-inside: avoid; }
    .example strong { display: block; color: #5c6b82; font-size: 8pt; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; }
    .example pre { overflow: hidden; margin: 6px 0 0; white-space: pre-wrap; color: #1a2332; font: 8.7pt/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .example pre b { display: inline-block; min-width: 3.4rem; color: #5c6b82; font-family: "Segoe UI", ui-sans-serif, system-ui, sans-serif; font-size: 8pt; font-weight: 750; letter-spacing: .04em; text-transform: uppercase; }
    .example p, .more-examples { margin-top: 6px; color: #5c6b82; font-size: 9pt; }
    .workpad { margin-top: 16px; }
    .fields { display: grid; grid-template-columns: 1.4fr .8fr .9fr; gap: 12px; margin-top: 8px; }
    .fields div { display: grid; gap: 6px; color: #5c6b82; font-size: 8pt; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
    .fields i, .writing-lines i { display: block; border-bottom: 1px solid #c5d0de; }
    .fields i { height: 18px; }
    .writing-lines { display: grid; gap: 16px; margin-top: 14px; }
    .footer-cue { margin-top: 18px; padding-top: 8px; border-top: 1px solid #e4ebf3; color: #5c6b82; font-size: 8.5pt; font-style: italic; }
    .solution-stem { margin-top: 8px; color: #3d4b63; }
    .cues { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 8px; margin: 12px 0 0; }
    .cues div { padding: 8px 10px; border-top: 2px solid #2436b0; background: #f5f7fc; break-inside: avoid; }
    .cues dt { color: #2436b0; font-size: 7.5pt; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
    .cues dd { margin: 3px 0 0; color: #1a2332; font-size: 9pt; }
    .fallback-cue, .equation { margin-top: 10px; padding: 8px 10px; border-left: 2px solid #8b98ad; background: #f6f8fb; color: #3d4b63; }
    .equation b { display: block; margin-bottom: 2px; color: #2436b0; font-size: 7.5pt; letter-spacing: .06em; text-transform: uppercase; }
    .complexity { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .complexity span { display: inline-flex; gap: 6px; padding: 3px 7px; border: 1px solid #d5deea; border-radius: 2px; color: #3d4b63; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.5pt; }
    .complexity b { color: #1a2332; font-family: "Segoe UI", ui-sans-serif, system-ui, sans-serif; font-weight: 750; }
    .reference-code { margin-top: 12px; break-inside: avoid; }
    .reference-code pre { overflow: visible; margin: 6px 0 0; padding: 10px 12px; border-left: 3px solid #2436b0; background: #f4f6fb; color: #1a2332; white-space: pre-wrap; font: 8.15pt/1.42 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .code-unavailable, .empty { margin-top: 16px; padding: 12px; border: 1px dashed #b7c3d4; color: #5c6b82; font-size: 10pt; }
    .colophon { display: flex; justify-content: space-between; gap: 12px; margin-top: 22px; padding-top: 8px; border-top: 1px solid #d5deea; color: #8b98ad; font-size: 8pt; letter-spacing: .04em; text-transform: uppercase; }
    .colophon span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .colophon span:nth-child(2) { flex: 1; text-align: center; }
    .mark, .difficulty, .tags span, .check, .cues div, .plan-note, .reference-code pre { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @media screen and (max-width: 720px) {
      .ritual ol, .fields { grid-template-columns: 1fr 1fr; }
      .facts { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    }
    @media print {
      html, body { background: #fff; }
      .screen-only { display: none !important; }
      .sheet { width: auto; margin: 0; padding: 0; border-top: 0; box-shadow: none; }
      .cover { border-top: 4px solid #2436b0; padding-top: 12px; }
      .problem--practice { break-before: page; margin-top: 0; padding-top: 2px; border-top: 0; }
      .problem--cheat { break-inside: auto; }
      .reference-code { break-inside: auto; }
    }
  </style>`;
}

function packLabel(kind: PlanPrintKind): string {
  if (kind === 'plan') return 'Study plan';
  if (kind === 'problems') return 'Practice booklet';
  return 'Solution cheat sheet';
}

function coverFacts(kind: PlanPrintKind, plan: PrintablePlan): string {
  const count = plan.problems.length;
  const middle =
    kind === 'cheat-sheet'
      ? '<div><dt>Use</dt><dd>After practice</dd></div>'
      : `<div><dt>Time</dt><dd>${escapePlanPrintHtml(hoursLabel(count))}</dd></div>`;
  return `<dl class="facts"><div><dt>Sessions</dt><dd>${count}</dd></div>${middle}<div><dt>Printed</dt><dd>${escapePlanPrintHtml(printedOn())}</dd></div></dl>`;
}

function coverCopy(kind: PlanPrintKind): string {
  if (kind === 'plan') {
    return 'Each row is one hour. Check it off when the session is done, and run the weekly mock only after that week’s sessions.';
  }
  if (kind === 'problems') {
    return 'One problem to a page. Write the approach in the space below, and keep the answer key closed until the last fifteen minutes.';
  }
  return 'Pattern, trap, complexity, and a reference solution. Open this only after the practice page.';
}

/** Build a self-contained, paper-friendly document that can be saved as a PDF. */
export function buildPlanPrintHtml(kind: PlanPrintKind, plan: PrintablePlan): string {
  const label = packLabel(kind);
  const documentTitle = `${plan.title} — ${label}`;
  const body =
    plan.problems.length === 0
      ? '<p class="empty">This plan has no printable problems yet.</p>'
      : kind === 'plan'
        ? studyPlanMarkup(plan)
        : kind === 'problems'
          ? plan.problems
              .map((problem, index) => practiceProblemMarkup(problem, index, plan.problems.length))
              .join('')
          : plan.problems.map(cheatSheetProblemMarkup).join('');
  return `<!doctype html>
  <html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapePlanPrintHtml(documentTitle)}</title>${printStyles()}</head>
  <body id="linear-print-root">
    <div class="screen-only"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
    <article class="sheet">
      <header class="cover">
        <div class="mast"><span class="mark" aria-hidden="true">Lb</span><span class="brand">LinearBits</span><span class="kind">${escapePlanPrintHtml(label)}</span></div>
        <h1>${escapePlanPrintHtml(plan.title)}</h1>
        <p class="subtitle">${coverCopy(kind)}</p>
        ${coverFacts(kind, plan)}
        ${plan.notes ? `<aside class="plan-note"><p class="label">Plan note</p><p>${escapePlanPrintHtml(plan.notes)}</p></aside>` : ''}
      </header>
      ${kind === 'plan' || kind === 'problems' ? ritualMarkup() : ''}
      <main>${body}</main>
      <footer class="colophon"><span>LinearBits</span><span>${escapePlanPrintHtml(plan.title)}</span><span>${escapePlanPrintHtml(label)}</span></footer>
    </article>
  </body></html>`;
}

function loadingDocument(title: string, kind: PlanPrintKind): string {
  const label = packLabel(kind).toLowerCase();
  return planPrintStatusDocument({
    title,
    heading: `Preparing your ${label}`,
    detail: 'Gathering prompts, examples, and reference solutions.',
    busy: true,
  });
}

function errorDocument(title: string): string {
  return planPrintStatusDocument({
    title,
    heading: 'We could not prepare this print pack.',
    detail: 'Close this view and try again. Your plan is unchanged.',
  });
}

interface PlanPrintSink {
  write(html: string): boolean;
  readonly closed: boolean;
}

/**
 * Fill a popup tab or an in-page preview. A closed sink is skipped so a
 * learner who dismisses the pack mid-prepare does not leave the host stuck
 * in "printing".
 */
function renderPlanPrint(
  sink: PlanPrintSink,
  kind: PlanPrintKind,
  source: PlanPrintSource,
  handlers: { onReady?: () => void; onError?: () => void } = {},
): void {
  const write = (html: string): boolean => sink.write(html);
  write(loadingDocument(source.title, kind));

  void preparePlanPrint(source)
    .then((plan) => {
      if (sink.closed) return;
      if (!write(buildPlanPrintHtml(kind, plan))) throw new Error('print document failed');
    })
    .then(
      () => handlers.onReady?.(),
      () => {
        try {
          write(errorDocument(source.title));
        } catch {
          // The sink is gone; the host still has to settle.
        }
        handlers.onError?.();
      },
    );
}

export function renderPlanPrintInPopup(
  popup: Window,
  kind: PlanPrintKind,
  source: PlanPrintSource,
  handlers: { onReady?: () => void; onError?: () => void } = {},
): void {
  renderPlanPrint(
    {
      write: (html) => writePlanPrintDocument(popup, html),
      get closed() {
        return popup.closed;
      },
    },
    kind,
    source,
    handlers,
  );
}

export function renderPlanPrintInPreview(
  preview: PlanPrintPreview,
  kind: PlanPrintKind,
  source: PlanPrintSource,
  handlers: { onReady?: () => void; onError?: () => void } = {},
): void {
  renderPlanPrint(preview, kind, source, handlers);
}
