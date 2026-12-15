export function completeJavaSource(source: string): string {
  const trimmed = source.trim();
  if (/\b(?:class|interface|record|enum)\s+[A-Za-z_$][\w$]*/.test(trimmed)) return trimmed;
  const imports = [...trimmed.matchAll(/^import\s+[^;]+;\s*$/gm)].map((match) => match[0].trim());
  const body = trimmed.replace(/^import\s+[^;]+;\s*$/gm, '').trim();
  const indented = body
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n');
  return `${imports.length ? `${imports.join('\n')}\n\n` : ''}class Solution {\n${indented}\n}`;
}
