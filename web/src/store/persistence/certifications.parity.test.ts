import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CERTIFICATION_RULES, type CertificationDefinition } from './certifications';

/**
 * The server awards certifications from `rules.go`; this module only paints the
 * learner's standing from its own copy. A copy that drifts shows a learner as
 * eligible for a credential the server refuses (or hides one it would grant),
 * so the two catalogs are compared field by field from the Go source.
 */
const RULES_GO = resolve(
  import.meta.dirname,
  '../../../../backend/internal/domains/learning/certifications/rules.go',
);

function parseGoRules(source: string): CertificationDefinition[] {
  const rulesVersion = source.match(/const RulesVersion = "([^"]+)"/)?.[1];
  const kinds = new Map(
    [...source.matchAll(/^\s*(\w+)\s+RequirementKind\s*=\s*"([^"]+)"/gm)].map((match) => [
      match[1]!,
      match[2]!,
    ]),
  );
  const catalog = source.match(/\nvar rules = \[\]Certification\{\n([\s\S]*?)\n\}\n/)?.[1] ?? '';
  // gofmt puts each rule's braces alone on a line at one tab of indent.
  return [...catalog.matchAll(/^\t\{\n([\s\S]*?)\n\t\},$/gm)].map(([, body = '']) => {
    const field = (name: string) => body.match(new RegExp(`\\b${name}:\\s*"([^"]*)"`))?.[1] ?? '';
    const version =
      body.match(/\bVersion:\s*(\w+)/)?.[1] === 'RulesVersion' ? rulesVersion : field('Version');
    const requirements = [...body.matchAll(/\{Kind:\s*(\w+),\s*(Count|Days):\s*(\d+)\}/g)].map(
      ([, kind = '', unit, value]) => ({
        kind: kinds.get(kind) ?? `unknown:${kind}`,
        [unit === 'Days' ? 'days' : 'count']: Number(value),
      }),
    );
    return {
      id: field('ID'),
      title: field('Title'),
      description: field('Description'),
      version: version ?? '',
      requirements,
    } as unknown as CertificationDefinition;
  });
}

describe.skipIf(!existsSync(RULES_GO))('certification rules parity with rules.go', () => {
  const goRules = parseGoRules(readFileSync(RULES_GO, 'utf8'));

  it('parses the Go catalog', () => {
    expect(goRules.map((rule) => rule.id)).toEqual([
      'dsa-foundations',
      'dsa-practitioner',
      'dsa-master',
    ]);
    expect(goRules.every((rule) => rule.requirements.length > 0)).toBe(true);
  });

  it('mirrors every rule, version and threshold the server awards on', () => {
    expect(CERTIFICATION_RULES).toEqual(goRules);
  });
});
