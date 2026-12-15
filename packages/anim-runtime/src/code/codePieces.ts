export interface CodePiece {
  id: string;
  code: string;
  role: string;
}

const MAX_PIECE_LINES = 8;
const MIN_PIECES = 4;
/** Maximum blocks in the reassemble tray. */
export const MAX_PIECES = 6;
/** Minimum blocks after brace/preamble strip — can be lower than MIN_PIECES. */
export const MIN_REASSEMBLE_PIECES = 2;

const RE_FUNC = /^func\s/;
const RE_FOR = /^for\s/;
const RE_IF = /^if\s/;
const RE_ELSE_IF = /^else if\s/;
const RE_ELSE_BRACE = /^else\s*\{/;
const RE_RETURN = /^return\s/;
const RE_PACKAGE = /^package\s/;
const RE_IMPORT = /^import\s/;
const RE_ELSE_CASE = /^(else\b|case\b|default:)/;
const RE_ASSIGN = /:=/;
const RE_IDENT_ASSIGN = /^[A-Za-z_][\w.]*\s*=/;
const RE_KEYWORD = /^(var|const|type|go|defer|select|switch)\b/;
const RE_ELSE = /^else/;
const RE_NON_WORD = /\W+/g;

function roleFromLine(line: string): string {
  const t = line.trim();
  if (RE_FUNC.test(t)) return 'function signature';
  if (RE_FOR.test(t)) return 'loop';
  if (RE_IF.test(t)) return 'conditional';
  if (RE_ELSE_IF.test(t)) return 'else-if branch';
  if (RE_ELSE_BRACE.test(t) || t === 'else {') return 'else branch';
  if (RE_RETURN.test(t)) return 'return statement';
  if (t === '}' || t.startsWith('}')) return 'close block';
  if (RE_PACKAGE.test(t)) return 'package declaration';
  if (RE_IMPORT.test(t)) return 'import';
  if (t.startsWith('//')) return 'comment';
  return t.slice(0, 48) || 'code block';
}

function stableId(index: number, firstLine: string): string {
  const slug = firstLine.trim().replace(RE_NON_WORD, '-').slice(0, 24) || 'block';
  return `p${index}-${slug}`;
}

function isHeaderLine(trimmed: string): boolean {
  return (
    trimmed.startsWith('//') ||
    trimmed.startsWith('package ') ||
    trimmed.startsWith('import ') ||
    trimmed === '' ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*')
  );
}

function countLeadingHeaderLines(lines: string[]): number {
  let i = 0;
  let inImportBlock = false;
  while (i < lines.length) {
    const trimmed = (lines[i] ?? '').trim();
    if (inImportBlock) {
      i++;
      if (trimmed === ')' || trimmed.endsWith(')')) {
        inImportBlock = false;
      }
      continue;
    }
    if (/^import\s*\($/.test(trimmed)) {
      inImportBlock = true;
      i++;
      continue;
    }
    if (isHeaderLine(trimmed)) {
      i++;
      continue;
    }
    break;
  }
  return i;
}

/** True when a line after `}` should start a new tray piece (not else/case). */
function isPostCloseStatement(trimmed: string): boolean {
  if (!trimmed || trimmed === '}' || trimmed.startsWith('}')) return false;
  if (RE_ELSE_CASE.test(trimmed)) return false;
  if (RE_ASSIGN.test(trimmed)) return true;
  if (RE_IDENT_ASSIGN.test(trimmed)) return true;
  if (RE_KEYWORD.test(trimmed)) return true;
  return false;
}

function firstMeaningfulLine(code: string): string {
  return (code.split('\n').find((l) => l.trim()) ?? '').trim();
}

/** Prefer keeping post-`}` statement chunks as their own tray pieces when capping. */
function isProtectedStatementHead(code: string): boolean {
  return isPostCloseStatement(firstMeaningfulLine(code));
}

function isSplitBoundary(trimmed: string, prevTrimmed = ''): boolean {
  if (RE_FUNC.test(trimmed)) return true;
  if (RE_FOR.test(trimmed)) return true;
  if (RE_IF.test(trimmed)) return true;
  if (RE_ELSE.test(trimmed)) return true;
  if (RE_RETURN.test(trimmed)) return true;
  // After a closed block, start a new piece for the next statement group
  // (e.g. `rightBit := …` or `ans = i` following a `for` / `if` body).
  if (prevTrimmed === '}' && isPostCloseStatement(trimmed)) return true;
  return false;
}

/** True when every non-empty line is exactly `{` or `}`. */
export function isBraceOnlyPiece(code: string): boolean {
  const lines = code
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 0 && lines.every((l) => l === '{' || l === '}');
}

/** Fold standalone `{` / `}` pieces into neighboring blocks without changing join order. */
export function mergeBraceOnlyPieces(pieces: CodePiece[]): CodePiece[] {
  if (pieces.length === 0) return pieces;

  const out: CodePiece[] = [];
  let pending = '';

  for (const p of pieces) {
    if (isBraceOnlyPiece(p.code)) {
      pending = pending ? `${pending}\n${p.code}` : p.code;
      continue;
    }

    if (pending) {
      out.push({ ...p, code: `${pending}\n${p.code}` });
      pending = '';
    } else {
      out.push({ ...p });
    }
  }

  if (pending && out.length > 0) {
    const last = out[out.length - 1]!;
    out[out.length - 1] = {
      ...last,
      code: `${last.code}\n${pending}`,
    };
  } else if (pending) {
    out.push({ ...pieces[0]!, code: pending });
  }

  return out;
}

/** True when every non-empty line is preamble (package, import, comments). */
export function isPreambleOnlyPiece(code: string): boolean {
  const lines = code.split('\n');
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  return nonEmpty.length > 0 && countLeadingHeaderLines(lines) === lines.length;
}

/** Drop leading package/import/comment-only blocks from the puzzle tray. */
export function stripPreamblePieces(pieces: CodePiece[]): CodePiece[] {
  let i = 0;
  while (i < pieces.length && isPreambleOnlyPiece(pieces[i]!.code)) i++;
  let rest = pieces.slice(i);
  if (rest.length === 0) return rest;
  const first = rest[0]!;
  const lines = first.code.split('\n');
  const drop = countLeadingHeaderLines(lines);
  if (drop === 0) return rest;
  const code = lines.slice(drop).join('\n');
  if (!code.trim()) return rest.slice(1);
  rest = [{ ...first, code }, ...rest.slice(1)];
  return rest;
}

/** Fold leading bare `}` lines into the previous piece (keeps trays free of orphan closers). */
export function foldLeadingCloseBraces(pieces: CodePiece[]): CodePiece[] {
  if (pieces.length < 2) return pieces;
  const out: CodePiece[] = [];
  for (const p of pieces) {
    const lines = p.code.split('\n');
    let drop = 0;
    while (drop < lines.length && lines[drop]!.trim() === '}') drop++;
    if (drop === 0 || out.length === 0) {
      out.push({ ...p });
      continue;
    }
    const leading = lines.slice(0, drop).join('\n');
    const rest = lines.slice(drop).join('\n');
    const prev = out[out.length - 1]!;
    out[out.length - 1] = { ...prev, code: `${prev.code}\n${leading}` };
    if (!rest.trim()) continue;
    const firstLine = rest.split('\n').find((l) => l.trim()) ?? rest;
    out.push({
      id: stableId(out.length, firstLine),
      code: rest,
      role: roleFromLine(firstLine),
    });
  }
  return out;
}

/**
 * Merge adjacent blocks until at most MAX_PIECES, preserving join order.
 * Prefers merging short neighbors over swallowing protected statement heads
 * (post-`}` assignments like `rightBit := …`).
 */
export function capToMaxPieces(pieces: CodePiece[]): CodePiece[] {
  if (pieces.length <= MAX_PIECES) return pieces;

  let current = pieces.map((p) => ({ ...p }));
  while (current.length > MAX_PIECES) {
    let bestI = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < current.length - 1; i++) {
      const left = current[i]!;
      const right = current[i + 1]!;
      const leftLines = left.code.split('\n').length;
      const rightLines = right.code.split('\n').length;
      let score = leftLines + rightLines;
      // Keep post-close statement chunks as their own tray pieces when possible.
      if (isProtectedStatementHead(right.code)) score += 200;
      if (isProtectedStatementHead(left.code) && rightLines <= 2) score += 40;
      score += Math.min(leftLines, rightLines);
      if (score < bestScore) {
        bestScore = score;
        bestI = i;
      }
    }
    const left = current[bestI]!;
    const right = current[bestI + 1]!;
    current = [
      ...current.slice(0, bestI),
      {
        id: left.id,
        code: `${left.code}\n${right.code}`,
        role: left.role,
      },
      ...current.slice(bestI + 2),
    ];
  }
  return current;
}

function finalizeReassemblePieces(source: string, pieces: CodePiece[]): CodePiece[] | null {
  const folded = foldLeadingCloseBraces(mergeBraceOnlyPieces(pieces));
  const capped = capToMaxPieces(folded);
  const stripped = stripPreamblePieces(capped)
    .map((p) => ({ ...p, code: p.code.replace(/^\n+|\n+$/g, '') }))
    .filter((p) => p.code.trim().length > 0);
  if (stripped.length < MIN_REASSEMBLE_PIECES) return null;
  if (norm(assembleDraft(source, stripped)) !== norm(source)) return null;
  return stripped;
}

/** Split source into ordered blocks for the reassemble puzzle. Returns null if unsuitable. */
export function splitCodeIntoPieces(source: string): CodePiece[] | null {
  const lines = source.split('\n');
  if (lines.length < 6) return null;

  const rawBlocks: string[][] = [];
  let current: string[] = [];
  const headerLines = countLeadingHeaderLines(lines);
  let prevTrimmed = '';

  for (let i = headerLines; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    const shouldSplit =
      current.length > 0 &&
      (isSplitBoundary(trimmed, prevTrimmed) ||
        (current.length >= MAX_PIECE_LINES && trimmed !== ''));

    if (shouldSplit) {
      rawBlocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
    if (trimmed) prevTrimmed = trimmed;
  }

  if (current.length > 0) rawBlocks.push(current);

  let pieces = rawBlocks
    .map((block, i) => {
      const code = block.join('\n');
      if (!code.trim()) return null;
      const firstLine = block.find((l) => l.trim()) ?? block[0] ?? '';
      return {
        id: stableId(i, firstLine),
        code,
        role: roleFromLine(firstLine),
      };
    })
    .filter(Boolean) as CodePiece[];

  pieces = coarsenPieces(pieces);
  if (pieces.length < MIN_REASSEMBLE_PIECES) return null;

  const finalized = finalizeReassemblePieces(source, pieces);
  if (finalized) return finalized;

  // Fallback: split every N lines at blank boundaries
  const fallback = splitByLineGroups(lines);
  if (fallback && fallback.length >= MIN_PIECES) {
    return finalizeReassemblePieces(source, fallback);
  }
  return null;
}

function norm(s: string): string {
  return s
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim();
}

function coarsenPieces(pieces: CodePiece[]): CodePiece[] {
  if (
    pieces.length >= MIN_REASSEMBLE_PIECES &&
    pieces.every((p) => p.code.split('\n').length <= MAX_PIECE_LINES)
  ) {
    return pieces;
  }

  const merged: CodePiece[] = [];
  let buf: CodePiece[] = [];

  const flush = () => {
    if (buf.length === 0) return;
    const first = buf[0]!;
    merged.push({
      id: first.id,
      code: buf.map((p) => p.code).join('\n'),
      role: first.role,
    });
    buf = [];
  };

  for (const p of pieces) {
    const lines = p.code.split('\n').length;
    const bufLines = buf.reduce((n, b) => n + b.code.split('\n').length, 0);
    if (
      buf.length > 0 &&
      (bufLines + lines > MAX_PIECE_LINES || merged.length + buf.length >= pieces.length - 1)
    ) {
      flush();
    }
    buf.push(p);
    if (buf.reduce((n, b) => n + b.code.split('\n').length, 0) >= 3) flush();
  }
  flush();

  return merged.length >= MIN_REASSEMBLE_PIECES ? merged : pieces;
}

function splitByLineGroups(lines: string[]): CodePiece[] | null {
  const targetSize = Math.max(3, Math.ceil(lines.length / 10));
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    current.push(line);
    const isBlank = line.trim() === '';
    if (current.length >= targetSize && (isBlank || current.length >= targetSize + 2)) {
      blocks.push(current);
      current = [];
    }
  }
  if (current.length > 0) blocks.push(current);

  if (blocks.length < MIN_PIECES) return null;

  return blocks
    .map((block, i) => {
      const code = block.join('\n');
      if (!code.trim()) return null;
      const firstLine = block.find((l) => l.trim()) ?? '';
      return { id: stableId(i, firstLine), code, role: roleFromLine(firstLine) };
    })
    .filter(Boolean) as CodePiece[];
}

export function joinPieces(pieces: CodePiece[]): string {
  return pieces.map((p) => p.code).join('\n');
}

/** Preamble in reference before the first piece (package, imports, comments). */
export function preambleForPieces(reference: string, pieces: CodePiece[]): string {
  const first = pieces[0];
  if (!first) return '';
  const anchor = first.code.split('\n')[0]?.trim();
  if (!anchor) return '';
  const idx = reference.indexOf(anchor);
  if (idx <= 0) return '';
  return reference.slice(0, idx).replace(/\n+$/, '');
}

/** Full draft text: preamble + pieces with original spacing from reference. */
export function assembleDraft(reference: string, pieces: CodePiece[]): string {
  if (pieces.length === 0) return '';
  let pos = 0;
  let result = '';
  for (const piece of pieces) {
    const idx = reference.indexOf(piece.code, pos);
    if (idx < 0) {
      const body = joinPieces(pieces);
      const first = pieces[0];
      const anchor = first?.code.split('\n')[0]?.trim() ?? '';
      const start = anchor ? reference.indexOf(anchor) : -1;
      return start > 0 ? reference.slice(0, start) + body : body;
    }
    result += reference.slice(pos, idx) + piece.code;
    pos = idx + piece.code.length;
  }
  return result + reference.slice(pos);
}

function prepareCuratedPieces(curated: CodePiece[]): CodePiece[] | null {
  if (curated.length < MIN_REASSEMBLE_PIECES) return null;
  const stripped = stripPreamblePieces(foldLeadingCloseBraces(mergeBraceOnlyPieces(curated)));
  if (stripped.length < MIN_REASSEMBLE_PIECES) return null;
  return capToMaxPieces(stripped);
}

/** Curated override wins when it reconstructs source; else auto-split; else curated tray. Null = skip reassemble. */
export function resolveCodePieces(source: string, curated?: CodePiece[]): CodePiece[] | null {
  const prepared = curated ? prepareCuratedPieces(curated) : null;
  if (prepared && (!source.trim() || norm(assembleDraft(source, prepared)) === norm(source))) {
    return prepared;
  }
  if (source.trim()) {
    const auto = splitCodeIntoPieces(source);
    if (auto) return auto;
  }
  return prepared;
}
