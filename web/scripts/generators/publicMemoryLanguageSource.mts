import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { memoryLanguagePath } from '../lib/memoryLanguage.mjs';

export function memoryLanguageGrammarSource(learnRoot: string) {
  const pinPath = join(learnRoot, 'content/big-o-city-release/pin.json');
  const sourcePath = existsSync(pinPath)
    ? 'content/big-o-city-release/grammar.md'
    : 'docs/memory-room-grammar.md';
  const markdown = readFileSync(
    existsSync(pinPath) ? join(learnRoot, sourcePath) : memoryLanguagePath(sourcePath),
    'utf8',
  );
  if (existsSync(pinPath)) {
    const pin = JSON.parse(readFileSync(pinPath, 'utf8')) as {
      repository: string;
      commit: string;
      grammarSha256: string;
    };
    const digest = createHash('sha256').update(markdown).digest('hex');
    if (
      pin.repository !== 'LinearBits/linear-memory-language-oss' ||
      !/^[a-f0-9]{40}$/.test(pin.commit) ||
      digest !== pin.grammarSha256
    ) {
      throw new Error('The public Memory Language grammar does not match its pinned release');
    }
  }
  return { sourcePath, markdown };
}
