import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function compileTypes(tscBin, cwd, { stub, include, exclude = [], options = {}, pluginExtension }) {
  const project = mkdtempSync(join(tmpdir(), 'linearbits-sdk-types-'));
  try {
    const config = join(project, 'tsconfig.json');
    const source = pluginExtension ? project : cwd;
    if (pluginExtension) {
      const plugin = join(project, 'src/plugin');
      cpSync(join(cwd, 'src/plugin'), plugin, { recursive: true });
      writeFileSync(join(plugin, pluginExtension.name + '.ts'), pluginExtension.source);
      appendFileSync(join(plugin, 'index.ts'), `\nexport * from './${pluginExtension.name}.js';\n`);
    }
    writeFileSync(join(project, 'stubs.d.ts'), stub);
    writeFileSync(
      config,
      JSON.stringify({
        compilerOptions: {
          target: 'ES2023',
          lib: ['ES2023', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'bundler',
          strict: true,
          declaration: true,
          declarationMap: true,
          sourceMap: true,
          skipLibCheck: true,
          rootDir: join(source, 'src'),
          outDir: join(cwd, 'dist'),
          ...options,
        },
        include: ['stubs.d.ts', join(source, include)],
        exclude: exclude.map((pattern) => join(source, pattern)),
      }),
    );
    execFileSync(process.execPath, [tscBin, '-p', config], { cwd, stdio: 'inherit' });
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

export function buildPluginSdk(linearBitsRoot, tscBin, profile, pluginExtension) {
  if (!['courses', 'encyclopedia'].includes(profile))
    throw new Error(`Unknown SDK profile ${profile}`);
  const sdkDir = join(linearBitsRoot, 'packages/sdk');
  const runtimeDir = join(linearBitsRoot, 'packages/anim-runtime');
  if (!existsSync(tscBin)) {
    throw new Error(`Missing typescript compiler at ${tscBin}; run npm ci first.`);
  }
  const courses = profile === 'courses';
  if (courses) {
    rmSync(join(sdkDir, 'dist'), { recursive: true, force: true });
    rmSync(join(runtimeDir, 'dist'), { recursive: true, force: true });
  }
  if (
    courses ||
    !['js', 'd.ts'].every((ext) => existsSync(join(runtimeDir, 'dist/core/types.' + ext)))
  ) {
    compileTypes(tscBin, runtimeDir, {
      stub: "declare module 'react' {\n  export type ComponentType<P = Record<string, unknown>> = (props: P) => unknown;\n}\n",
      include: 'src/core/types.ts',
    });
  }
  if (courses) {
    execFileSync(process.execPath, [join(sdkDir, 'scripts/build-course-client.mjs')], {
      cwd: sdkDir,
      stdio: 'inherit',
    });
  }
  compileTypes(tscBin, sdkDir, {
    stub: [
      "declare module 'react' {",
      '  export function createElement(...args: unknown[]): unknown;',
      '}',
      "declare module '@linear-anim/runtime/board' {",
      '  export const ArrayRow: unknown;',
      '}',
      '',
    ].join('\n'),
    include: 'src/plugin/**/*.ts',
    pluginExtension,
    exclude: ['src/plugin/**/*.test.ts'],
    options: {
      exactOptionalPropertyTypes: true,
      noImplicitOverride: true,
      noUncheckedIndexedAccess: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noImplicitReturns: true,
      noFallthroughCasesInSwitch: true,
      paths: {
        '@linear-anim/runtime/core/types': [join(runtimeDir, 'dist/core/types.d.ts')],
      },
    },
  });
}
