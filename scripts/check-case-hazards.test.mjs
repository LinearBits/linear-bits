import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  extractRelativeSpecifiers,
  findCaseCollisions,
  findSelfResolvingImports,
} from './check-case-hazards.mjs';

test('findCaseCollisions detects files and directories differing only by case', () => {
  assert.deepEqual(
    findCaseCollisions(['src/Card.tsx', 'src/card.tsx', 'src/Other.ts']),
    [['src/Card.tsx', 'src/card.tsx']],
  );
  assert.deepEqual(findCaseCollisions(['src/UI/Button.tsx', 'src/ui/Badge.tsx']), [
    ['src/UI', 'src/ui'],
  ]);
  assert.deepEqual(findCaseCollisions(['src/Card.tsx', 'src/Badge.tsx']), []);
});

test('findSelfResolvingImports catches extensionless same-case-folded sibling imports', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lb-case-hazards-'));
  try {
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'src', 'admonition.tsx'),
      `/**\n * import { x } from './Admonition';\n */\n// import { y } from './Admonition';\nexport { Admonition } from './Admonition';\nimport x from './admonition.css';\n`,
    );
    assert.deepEqual(findSelfResolvingImports(['src/admonition.tsx'], tmp), [
      { file: 'src/admonition.tsx', specifier: './Admonition' },
    ]);
    assert.deepEqual(
      extractRelativeSpecifiers(
        `/** import './Ghost'; */\n// require('./Nope');\nimport('./Foo'); import pkg from 'pkg';`,
      ),
      ['./Foo'],
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
