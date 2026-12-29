import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { nativeLearnAppRoot } from '../../../scripts/lib/nativeLearnApp.mjs';

export function importNativeGeneratedModule<T>(url: URL): Promise<T> {
  const source = readFileSync(url, 'utf8');
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2022 },
  });
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
  return import(/* @vite-ignore */ moduleUrl) as Promise<T>;
}

const padRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * A file in the native Learn app, or null when its checkout (`apps/linear-learn/`
 * in the sibling linear-mobile repository) is absent, as in CI and Docker. With the
 * checkout present the URL comes back even if the file is gone, so the test fails.
 */
export function nativeLearnAppFile(relativePath: string): URL | null {
  const root = nativeLearnAppRoot(padRoot);
  return root ? pathToFileURL(join(root, relativePath)) : null;
}
