import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import {
  resolveSiblingCoursesDir,
  resolveSiblingEncyclopediaDir,
} from '../../scripts/lib/siblingCourses.mjs';
import type { ResolvedSiblingSuite } from './lib/siblingSuites.mjs';

const filename = 'software-licenses.txt';
const common = [
  'LICENSE',
  'NOTICE',
  'LICENSE-MAP.md',
  'TRADEMARKS.md',
  'COMMERCIAL-LICENSE.md',
  'CLA.md',
];
const application = ['LICENSE-CANVAS.md', 'ATTRIBUTIONS.md'];

const supplementalMIT: Record<string, string> = {
  '@draft-js-plugins/divider - 4.1.3': 'draft-js-plugins',
  '@draft-js-plugins/static-toolbar - 4.1.4': 'draft-js-plugins',
  '@duckdb/duckdb-wasm - 1.32.0': 'duckdb-wasm-1.32.0',
  '@hocuspocus/common - 3.4.4': 'hocuspocus',
  '@hocuspocus/provider - 3.4.4': 'hocuspocus',
  '@pdf-lib/fontkit - 1.1.1': 'fontkit-upstream',
  '@react-three/fiber - 9.8.2': 'react-three-fiber-9.8.2',
  '@uiw/codemirror-extensions-basic-setup - 4.25.14': 'uiw-4.25.14',
  '@uiw/react-codemirror - 4.25.14': 'uiw-4.25.14',
  'to-camel-case - 1.0.0': 'to-camel-case',
  'to-no-case - 1.0.2': 'to-camel-case',
  'to-space-case - 1.0.0': 'to-camel-case',
  'to-style - 1.3.3': 'to-style-1.3.3',
};

export function completeDependencyLicenses(root: string, generated: string) {
  const sections = generated.split(/^(?=## \S+ - \S+ \(.+\)$)/m);
  if (sections.length < 2) throw new Error('Missing dependency license list');
  return sections
    .map((section) => {
      const missing = /^## (\S+ - \S+) \((.+)\)$/.exec(section.trim());
      if (!missing) return section;
      const file = supplementalMIT[missing[1]];
      if (!file || missing[2] !== 'MIT') throw new Error(`Missing license text for ${missing[1]}`);
      const terms = readFileSync(join(root, 'web/scripts/licenses', file + '.txt'), 'utf8');
      if (!terms.includes('Permission is hereby granted'))
        throw new Error(`Incomplete MIT terms in ${file}`);
      const components =
        file === 'fontkit-upstream'
          ? readFileSync(join(root, 'web/scripts/licenses/fontkit-components-1.1.1.txt'), 'utf8')
          : '';
      return (
        [section.trimEnd(), terms.trimEnd(), components.trimEnd()].filter(Boolean).join('\n\n') +
        '\n\n'
      );
    })
    .join('');
}

export function softwareLicenses(root: string, suites: readonly ResolvedSiblingSuite[]) {
  const documents = new Map<string, string[]>();

  function include(folder: string, label: string, files: string[]) {
    for (const name of files) {
      const path = join(folder, name);
      if (!lstatSync(path).isFile() || realpathSync(path) !== join(realpathSync(folder), name)) {
        throw new Error(`Expected a regular license file: ${path}`);
      }
      const text = readFileSync(path, 'utf8');
      if (!text.trim()) throw new Error(`Empty license file: ${path}`);
      const labels = documents.get(text) ?? [];
      labels.push(`${label}/${name}`);
      documents.set(text, labels);
    }
  }

  include(root, 'linear-bits', [
    ...common,
    ...application,
    'LICENSE-AGPL',
    'LICENSE-CONTENT.md',
    'web/public/THIRD-PARTY-NOTICES.txt',
  ]);
  for (const dir of ['packages', 'extensions']) {
    for (const name of readdirSync(join(root, dir)).sort()) {
      const folder = join(dir, name);
      if (!existsSync(join(root, folder, 'package.json'))) continue;
      const files = [`${folder}/LICENSE`];
      const manifest = JSON.parse(readFileSync(join(root, folder, 'package.json'), 'utf8'));
      if (manifest.license === 'AGPL-3.0-or-later' || existsSync(join(root, folder, 'NOTICE'))) {
        files.push(`${folder}/NOTICE`);
      }
      include(root, 'linear-bits', files);
    }
  }
  for (const suite of suites) {
    if (!suite.mounts.some((mount) => mount.root === mount.sourceDir)) continue;
    const files = [...common];
    if (suite.id === 'memory-language') {
      files.push('LICENSE-CONTENT.md');
    } else {
      files.push(...application);
      if (
        readFileSync(join(suite.repoRoot, 'LICENSE'), 'utf8').startsWith('Business Source License')
      ) {
        files.push('LICENSE-AGPL');
      }
      if (suite.id === 'erp') {
        if (existsSync(join(suite.repoRoot, 'LICENSE-APACHE'))) files.push('LICENSE-APACHE');
        for (const name of ['industry-packs', 'label-templates', 'locale-egypt']) {
          files.push(`addons/${name}/LICENSE`, `addons/${name}/NOTICE`);
        }
        files.push('packages/erp-shared/LICENSE');
      }
    }
    include(suite.repoRoot, suite.repo, files);
  }
  const courses = resolveSiblingCoursesDir(root);
  const encyclopedia = resolveSiblingEncyclopediaDir(root);
  if (courses) include(courses, 'linear-courses', [...common, 'LICENSE-CONTENT.md']);
  if (encyclopedia) include(encyclopedia, 'linear-encyclopedia', [...common, 'LICENSE-CONTENT.md']);

  const sections = [
    'LinearBits software licenses and attributions',
    'Generated Memory Language and Big O City material retains its source terms.\n' +
      'https://github.com/LinearBits/linear-memory-language/blob/main/LICENSE-MAP.md\n' +
      'https://github.com/LinearBits/linear-memory-language/blob/main/city/LICENSE-MAP.md',
  ];
  documents.forEach((labels, text) => sections.push(`${labels.join('\n')}\n\n${text}`));
  return sections.join('\n\n' + '='.repeat(76) + '\n\n');
}

export function softwareLicensesPlugin(
  root: string,
  suites: readonly ResolvedSiblingSuite[],
): Plugin {
  return {
    name: 'linearbits-software-licenses',
    writeBundle({ dir }) {
      if (!dir) return;
      const file = join(dir, 'dependency-licenses.txt');
      const dependencies = completeDependencyLicenses(root, readFileSync(file, 'utf8'));
      writeFileSync(file, dependencies);
      writeFileSync(join(dir, filename), softwareLicenses(root, suites) + '\n\n' + dependencies);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/' + filename) return next();
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(softwareLicenses(root, suites));
      });
    },
  };
}
