import { describe, expect, it } from 'vitest';
import { TECH_SKILLS, TECH_SKILL_CATEGORIES } from './techSkills.data';

const CODE_KINDS = new Set(['language', 'framework', 'library', 'tool', 'database']);

describe('tech skills knowledge base', () => {
  const ids = new Set(TECH_SKILLS.map((s) => s.id));
  const categoryIds = new Set(TECH_SKILL_CATEGORIES.map((c) => c.id));

  it('has unique, non-empty ids and required fields', () => {
    const seen = new Set<string>();
    for (const s of TECH_SKILLS) {
      expect(s.id, `skill id: ${s.name}`).toBeTruthy();
      expect(s.name, `skill name: ${s.id}`).toBeTruthy();
      expect(s.summary, `skill summary: ${s.id}`).toBeTruthy();
      expect(seen.has(s.id), `duplicate id: ${s.id}`).toBe(false);
      seen.add(s.id);
    }
  });

  it('references only known categories, at least one per skill', () => {
    for (const s of TECH_SKILLS) {
      expect(s.categoryIds.length, `no category: ${s.id}`).toBeGreaterThan(0);
      for (const cid of s.categoryIds) {
        expect(categoryIds.has(cid), `${s.id} → unknown category ${cid}`).toBe(true);
      }
    }
  });

  it('has related edges pointing at real skills', () => {
    for (const s of TECH_SKILLS) {
      for (const rel of s.related ?? []) {
        expect(ids.has(rel.toId), `${s.id} → unknown related ${rel.toId}`).toBe(true);
      }
    }
  });

  it('uses unique lexicon names where set (jobs join key)', () => {
    const byLexicon = new Map<string, string>();
    for (const s of TECH_SKILLS) {
      if (!s.lexiconName) continue;
      const key = s.lexiconName.toLowerCase();
      expect(byLexicon.has(key), `duplicate lexiconName ${s.lexiconName}`).toBe(false);
      byLexicon.set(key, s.id);
    }
  });

  it('meets encyclopedia richness bar for every skill', () => {
    for (const s of TECH_SKILLS) {
      expect((s.lexiconName ?? '').trim().length, `lexiconName: ${s.id}`).toBeGreaterThan(0);
      expect(s.aliases?.length ?? 0, `aliases: ${s.id}`).toBeGreaterThanOrEqual(1);
      expect((s.description ?? '').trim().length, `description: ${s.id}`).toBeGreaterThan(40);
      expect(s.whenToUse?.length ?? 0, `whenToUse: ${s.id}`).toBeGreaterThanOrEqual(2);
      expect(s.whenNot?.length ?? 0, `whenNot: ${s.id}`).toBeGreaterThanOrEqual(2);
      expect(s.pitfalls?.length ?? 0, `pitfalls: ${s.id}`).toBeGreaterThanOrEqual(3);
      expect(s.interviewAngles?.length ?? 0, `interviewAngles: ${s.id}`).toBeGreaterThanOrEqual(3);
      expect(s.cheatSheet?.length ?? 0, `cheatSheet: ${s.id}`).toBeGreaterThanOrEqual(4);
      expect(s.reviewPoints?.length ?? 0, `reviewPoints: ${s.id}`).toBeGreaterThanOrEqual(3);
      expect(
        s.productionChecklist?.length ?? 0,
        `productionChecklist: ${s.id}`,
      ).toBeGreaterThanOrEqual(3);
      expect(s.usageExamples?.length ?? 0, `usageExamples: ${s.id}`).toBeGreaterThanOrEqual(2);
      for (const ex of s.usageExamples ?? []) {
        expect(
          (ex.code ?? '').trim().length,
          `example code empty on ${s.id}:${ex.title}`,
        ).toBeGreaterThan(0);
      }
      expect(s.docsUrl?.startsWith('https://'), `docsUrl: ${s.id}`).toBe(true);
      if (CODE_KINDS.has(s.kind)) {
        expect(
          s.usageExamples?.length ?? 0,
          `code kind usageExamples: ${s.id}`,
        ).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('covers the planned high-value additions and v1.1 systems fundamentals', () => {
    const required = [
      'dart',
      'fastapi',
      'flask',
      'express',
      'nestjs',
      'grpc',
      'rest',
      'websocket',
      'flutter',
      'react-native',
      'vite',
      'git',
      'linux',
      'nginx',
      'ansible',
      'prometheus',
      'grafana',
      'system-design',
      'concurrency',
      'caching',
      'auth-oauth',
      'observability',
      'microservices',
      'big-o',
      'c',
      'http-networking',
      'tls-pki',
      'web-security',
      'secrets-management',
      'openapi',
      'load-balancing',
      'rate-limiting',
      'consensus-raft',
      'cdc',
      'temporal',
      'iceberg',
      'neo4j',
      'tanstack-query',
      'web-performance',
    ];
    for (const id of required) {
      expect(ids.has(id), `missing skill ${id}`).toBe(true);
    }
    expect(TECH_SKILLS.length).toBeGreaterThanOrEqual(140);
    expect(TECH_SKILL_CATEGORIES.length).toBe(15);
  });

  it('attaches production readiness checklists to every published encyclopedia skill', () => {
    for (const skill of TECH_SKILLS) {
      expect(skill.productionChecklist?.length, skill.id).toBeGreaterThanOrEqual(3);
    }
  });
});
