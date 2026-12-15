/**
 * Normalize course Go solution snippets for display/type-along.
 * Strips package main, leading scene narrative, and blank-line clutter.
 * Does not reformat braces/indent (not gofmt).
 */

import { stripInnerBlankLines } from './strip-inner-blank-lines.mjs';

const DECL_RE = /^(import\b|func\b|type\b|const\b|var\b)/;
const SCENE_BANNER_RE = /^\/\/\s*---\s*.+\s*---\s*$/;

/**
 * @param {string} source
 * @returns {string}
 */
export function normalizeGoSnippet(source) {
  if (typeof source !== 'string' || !source.trim()) {
    return typeof source === 'string' ? '' : source;
  }

  let text = source.replace(/\r\n/g, '\n');

  // 1. Strip leading package main (+ blank lines after it).
  text = text.replace(/^package\s+main\s*\n+/, '');

  // 2. Drop leading // --- Scene --- (or similar) narrative before first declaration.
  text = dropLeadingSceneNarrative(text);

  // 3–4. Trim line noise, collapse consecutive blanks, densify function bodies.
  const lines = text.split('\n').map((l) => l.replace(/[ \t]+$/g, ''));
  while (lines.length > 0 && lines[0] === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const collapsed = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line === '') {
      blankRun++;
      if (blankRun === 1) collapsed.push('');
      continue;
    }
    blankRun = 0;
    collapsed.push(line);
  }

  text = stripInnerBlankLines(collapsed.join('\n'), 'go');

  if (!text) return '';
  return `${text}\n`;
}

/**
 * @param {string} text
 * @returns {string}
 */
function dropLeadingSceneNarrative(text) {
  const lines = text.split('\n');
  let i = 0;

  // Skip leading blanks.
  while (i < lines.length && lines[i].trim() === '') i++;
  if (i >= lines.length) return text;

  // Only strip when the first non-empty line is a // --- … --- banner.
  if (!SCENE_BANNER_RE.test(lines[i].trim())) return text;

  let j = i;
  while (j < lines.length) {
    const trimmed = lines[j].trim();
    if (trimmed === '') {
      j++;
      continue;
    }
    if (trimmed.startsWith('//')) {
      j++;
      continue;
    }
    if (DECL_RE.test(trimmed)) break;
    // Hit non-comment, non-declaration content — abort strip.
    return text;
  }

  // Drop banner + following comment/blank lines up to (not including) first decl.
  return lines.slice(j).join('\n');
}
