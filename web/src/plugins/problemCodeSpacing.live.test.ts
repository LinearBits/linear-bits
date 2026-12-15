/**
 * Guardrail: problem solution sources must not stretch function bodies with
 * blank lines between statements. Format Document densifies the same way.
 */
import { describe, expect, it } from 'vitest';
import { ALTERNATIVE_APPROACHES } from '@linear-anim/animations/src/imported/alternativeApproaches';
import { PROBLEM_PORTS } from '@linear-anim/animations/src/imported/languagePorts';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import { countInnerBlankLines } from '@/lib/editor/stripInnerBlankLines';

type Lang = 'go' | 'python' | 'java';

function collectFailures(): string[] {
  const failures: string[] = [];

  const check = (label: string, code: string | undefined, lang: Lang) => {
    if (!code?.trim()) return;
    const n = countInnerBlankLines(code, lang);
    if (n > 0) failures.push(`${label}: ${n} inner-body blank line(s)`);
  };

  for (const problem of PREP_DATA) {
    check(`prep/${problem.id}/primary.go`, problem.code, 'go');
    for (const variant of problem.variants ?? []) {
      check(`prep/${problem.id}/variants/${variant.file}`, variant.text, 'go');
    }
  }

  for (const [id, ports] of Object.entries(PROBLEM_PORTS)) {
    check(`ports/${id}.python`, ports.python, 'python');
    check(`ports/${id}.java`, ports.java, 'java');
  }

  for (const [id, approaches] of Object.entries(ALTERNATIVE_APPROACHES)) {
    for (const approach of approaches) {
      check(`alt/${id}/${approach.id}.go`, approach.go, 'go');
      check(`alt/${id}/${approach.id}.python`, approach.python, 'python');
      check(`alt/${id}/${approach.id}.java`, approach.java, 'java');
    }
  }

  return failures;
}

describe('problem code spacing integrity', () => {
  it('has no blank lines inside function/method bodies', () => {
    const failures = collectFailures();
    expect(failures, failures.slice(0, 20).join('\n')).toEqual([]);
  });
});
