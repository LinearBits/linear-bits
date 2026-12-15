import { DEFAULT_SCRATCH_LANG, type ScratchLang } from '@/store/persistence/scratchTemplates';

/**
 * Accurately detects the programming language (java, go, python, typescript, javascript)
 * from arbitrary raw source code snippets.
 */
export function detectLanguage(code: string): ScratchLang {
  const trimmed = code.trim();
  if (!trimmed) return DEFAULT_SCRATCH_LANG;

  // 1. Check for Go markers (highest specificity)
  const isGo =
    // `package main`, never Java's `package com.example;`
    /^\s*package\s+[a-z_][a-z0-9_]*\s*(?:\/\/.*)?$/m.test(trimmed) ||
    /^\s*func\s+(?:\([^)]+\)\s*)?[A-Za-z0-9_]+\s*\(/m.test(trimmed) ||
    /\bimport\s+\(\s*["'][^"']+["']\s*\)/m.test(trimmed) ||
    /\btype\s+[A-Z]\w*\s+struct\s*\{/m.test(trimmed) ||
    /\bfmt\.(?:Print|Println|Printf|Sprintf)\b/.test(trimmed) ||
    /\bvar\s+\w+\s+\[\](?:int|string|byte|bool)/.test(trimmed);

  if (isGo) return 'go';

  // 2. Java markers: JDK imports, System.out, typed method signatures and parameters.
  // A TypeScript member is `public name(` (one word before the paren); a Java
  // method is `public Type name(` (two), so TS modifiers never count as a type.
  const isJava =
    /^\s*(?:import\s+javax?\.[\w.*]+|package\s+[\w.]+)\s*;/m.test(trimmed) ||
    /\bSystem\.out\.print(?:ln|f)?\s*\(/.test(trimmed) ||
    /\bstatic\s+void\s+main\s*\(\s*String/.test(trimmed) ||
    /\b(?:public|private|protected)\s+(?:static\s+)?(?:final\s+)?(?!(?:async|get|set|readonly|override|abstract|static|declare)\b)[A-Za-z_]\w*(?:<[^()=;]*>)?(?:\[\])*\s+[A-Za-z_]\w*\s*\(/.test(
      trimmed,
    ) ||
    /\(\s*(?:final\s+)?(?:int|long|double|boolean|char|String)(?:\[\])+\s+\w+\s*[,)]/.test(
      trimmed,
    ) ||
    // `new HashMap<>()` or boxed type arguments; TypeScript writes `<number>`.
    /\bnew\s+[A-Z]\w*\s*<\s*(?:>|(?:Integer|Long|Character|Boolean|Double|String)\b)/.test(trimmed);

  if (isJava) return 'java';

  // 3. Check for Python markers
  let pythonScore = 0;
  if (/^\s*(?:def|class)\s+[A-Za-z_]\w*\s*(?:\([^)]*\))?\s*:/m.test(trimmed)) pythonScore += 5;
  if (/^\s*from\s+[\w.]+\s+import\s+/m.test(trimmed)) pythonScore += 4;
  if (/^\s*import\s+[\w.]+(\s+as\s+\w+)?$/m.test(trimmed)) pythonScore += 3;
  if (/\bself\.[A-Za-z_]/.test(trimmed)) pythonScore += 4;
  if (/\belif\b\s+/.test(trimmed)) pythonScore += 4;
  if (/\b(?:None|True|False)\b/.test(trimmed)) pythonScore += 3;
  if (/\bprint\s*\(/.test(trimmed)) pythonScore += 1;
  if (/\bin\s+range\s*\(/.test(trimmed)) pythonScore += 4;
  if (/^\s*#\s+/m.test(trimmed)) pythonScore += 2;
  if (/->\s*(?:list|dict|int|str|bool|None|Tuple|Optional)[\w\[\], ]*:/m.test(trimmed))
    pythonScore += 5;

  // In Python, def/class don't end in { but in :
  const hasPythonDef = /^\s*def\s+[A-Za-z_]\w*\s*\([^)]*\)\s*(?:->[^:]+)?:\s*$/m.test(trimmed);
  const hasPythonClass = /^\s*class\s+[A-Za-z_]\w*(?:\([^)]*\))?\s*:\s*$/m.test(trimmed);
  if (pythonScore >= 4 && (hasPythonDef || hasPythonClass)) {
    return 'python';
  }

  // 4. TypeScript vs JavaScript
  // Check explicit TypeScript syntax
  let tsScore = 0;
  if (/\binterface\s+[A-Z]\w*(?:\s*<[^>]+>)?\s*\{/.test(trimmed)) tsScore += 5;
  if (/\btype\s+[A-Z]\w*(?:\s*<[^>]+>)?\s*=\s*/.test(trimmed)) tsScore += 5;
  if (
    /:\s*(?:number|string|boolean|void|any|unknown|never|ListNode|TreeNode|\[\]|Map<|Set<|Record<)/.test(
      trimmed,
    )
  )
    tsScore += 4;
  if (/\bas\s+(?:const|[A-Z]\w*)/.test(trimmed)) tsScore += 3;
  if (/<[A-Z]\w*(?:,\s*[A-Z]\w*)*>\s*\(/.test(trimmed)) tsScore += 3;
  if (/\b(?:public|private|protected|readonly|override)\s+\w+/.test(trimmed)) tsScore += 4;
  if (/\bfunction\s+\w+\s*\([^)]*:\s*[A-Za-z0-9_\[\]]+/.test(trimmed)) tsScore += 4;
  if (/\bconst\s+\w+\s*:\s*[A-Z]\w+/.test(trimmed)) tsScore += 4;

  if (tsScore >= 3) return 'typescript';

  // Check if it's JavaScript or default to TypeScript (which is a superset of JS)
  const isJs =
    /\b(?:const|let|var|function|class|return|console\.log)\b/.test(trimmed) || /=>/.test(trimmed);

  if (isJs && tsScore === 0) {
    // If pure JS with no annotations, classify as javascript
    return 'javascript';
  }

  return 'typescript';
}
