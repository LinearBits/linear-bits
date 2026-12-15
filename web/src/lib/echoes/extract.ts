/**
 * Turn one problem's solution into {@link EchoBlock}s.
 *
 * Section-level blocks come straight from {@link sectionize} (the same bands the
 * learner types), so a runtime click on a band and the build-time index agree by
 * construction. A second statement-level pass emits any single line that matches
 * a named concept (a bare swap, a midpoint, a visited-mark) so it can echo even
 * when it's buried inside a larger block. Pure and framework-free.
 */
import { normalizeSource, trimTrailing } from '@linearbits/typealong/typeAlongEngine';
import { sectionize } from '@linearbits/typealong/typeAlongSections';
import { matchConcepts } from './concepts';
import { shapeHash, tokenCount } from './fingerprint';
import type { EchoBlock } from './types';

export interface ExtractInput {
  problemId: string;
  title: string;
  difficulty: string;
  lang: string;
  /** Whole-solution source (any language sectionize handles). */
  code: string;
  /** True for the primary solution, false for a language port / alt variant. */
  primary?: boolean;
}

/** Cap a stored snippet so the generated artifact stays lean. */
const MAX_SNIPPET = 600;
/** Below this token count a line/section is too trivial to fingerprint. */
const MIN_SECTION_TOKENS = 5;

function isPureCloser(text: string): boolean {
  return /^[)}\];,]+;?$/.test(text.trim());
}

/** Import / package / module boilerplate — not an algorithmic block. */
function isBoilerplate(line: string): boolean {
  return /^\s*(import|package|from\s+\S+\s+import|using|#include|require\s*\(|@\w|export\s+(default\s+)?(class|function)?\b)/.test(
    line,
  );
}

/** A section is noise if every non-blank line is import/package boilerplate. */
function isBoilerplateSection(text: string): boolean {
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  return lines.length > 0 && lines.every(isBoilerplate);
}

function clip(text: string): string {
  const t = trimTrailing(text);
  return t.length > MAX_SNIPPET ? `${t.slice(0, MAX_SNIPPET - 1)}…` : t;
}

export function extractBlocks(input: ExtractInput): EchoBlock[] {
  const norm = normalizeSource(input.code);
  if (!norm.trim()) return [];
  const lines = norm.split('\n');
  const sections = sectionize(norm);
  const base = {
    problemId: input.problemId,
    title: input.title,
    difficulty: input.difficulty,
    lang: input.lang,
    primary: input.primary ?? true,
  };
  const blocks: EchoBlock[] = [];

  sections.forEach((sec, sectionIndex) => {
    const text = trimTrailing(lines.slice(sec.startLine, sec.endLine + 1).join('\n'));
    if (text.trim() && !isBoilerplateSection(text)) {
      const concepts = matchConcepts(text);
      // Keep a section block if it names a concept or is substantial enough to
      // cluster structurally — skip trivial 1–2 token sections (`return x`, `}`).
      if (concepts.length > 0 || tokenCount(text, input.lang) >= MIN_SECTION_TOKENS) {
        blocks.push({
          ...base,
          kind: sec.kind,
          level: 'section',
          sectionIndex,
          snippet: clip(text),
          shapeHash: shapeHash(text, input.lang),
          concepts,
        });
      }
    }

    // Statement pass — a single line that names a concept becomes its own block.
    for (let li = sec.startLine; li <= sec.endLine; li++) {
      const raw = lines[li];
      if (raw === undefined) continue;
      const lt = raw.trim();
      if (lt.length === 0 || isPureCloser(lt)) continue;
      const concepts = matchConcepts(lt);
      if (concepts.length === 0) continue;
      blocks.push({
        ...base,
        kind: 'statement',
        level: 'statement',
        sectionIndex,
        snippet: clip(lt),
        shapeHash: shapeHash(lt, input.lang),
        concepts,
      });
    }
  });

  return blocks;
}
