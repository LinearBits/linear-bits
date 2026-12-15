import type { RunResult } from '@/lib/run';
import type { SuiteReport } from './runStudioShared';

/** Markdown run report: code + input + outcome, ready to paste into notes or a PR. */
export function buildRunMarkdown({
  title,
  lang,
  code,
  inputText,
  caseLabel,
  result,
  suiteReport,
}: {
  title: string;
  lang: string;
  code: string;
  inputText: string;
  caseLabel: string;
  result: RunResult | null;
  suiteReport: SuiteReport | null;
}): string {
  const sections: string[] = [`## ${title} — run report`, '', `\`\`\`${lang}`, code.trim(), '```'];
  if (inputText.trim()) {
    sections.push('', `### Input · ${caseLabel}`, '', '```json', inputText.trim(), '```');
  }
  if (suiteReport) {
    const passed = suiteReport.cases.filter((item) => item.passed).length;
    const perCase = suiteReport.measurement === 'per-case';
    sections.push('', `### Suite · ${passed}/${suiteReport.total} passed`, '');
    for (const item of suiteReport.cases) {
      // A combined run is measured once; only the total is a real number.
      const timing = perCase ? ` · ${Math.round(item.result.timeMs)}ms` : '';
      sections.push(`- ${item.passed ? '✅' : '❌'} ${item.testCase.label}${timing}`);
    }
    sections.push(
      '',
      `Measured ${Math.round(suiteReport.durationMs)}ms end to end (request to response, compile and network included).`,
    );
  } else if (result) {
    const status = result.error
      ? 'runner error'
      : result.ok
        ? 'ok'
        : `exit ${result.exitCode ?? '?'}`;
    sections.push('', `### Result · ${status} · ${Math.round(result.timeMs)}ms end to end`, '');
    if (result.stdout.trim()) sections.push('```', result.stdout.trim(), '```');
    if (result.stderr.trim()) sections.push('', '```', result.stderr.trim(), '```');
    if (result.error) sections.push('', `> ${result.error}`);
  }
  return `${sections.join('\n')}\n`;
}
