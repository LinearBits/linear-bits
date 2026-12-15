import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  compareApiReports,
  exportedNames,
  undeclaredExports,
} from './check-linearbits-sdk-api.mjs';

const base = `export interface Spec {
    id: string;
    title: string;
}
export declare function defineSpec(spec: Spec): Spec;
`;

test('collects exported declaration names', () => {
  assert.deepEqual([...exportedNames(base)].sort(), ['Spec', 'defineSpec']);
});

test('detects a declaration removed from one entry point while another still exports it', () => {
  const declaration = 'export declare function isMainModule(url: string): boolean;';
  const retained = `// --- course/course-cli.d.mts ---\n${declaration}\n`;
  const previous = `${retained}\n// --- course/course-track-review.d.mts ---\n${declaration}\n`;
  const diff = compareApiReports(previous, retained);
  assert.equal(diff.breaking, true);
  assert.deepEqual(diff.changedLines, [declaration]);
});

test('treats a new optional field and a new export as additive', () => {
  const next =
    base.replace('title: string;', 'title: string;\n    icon?: string;') +
    'export declare const HOST_API_VERSION = 1;\n';
  const diff = compareApiReports(base, next);
  assert.equal(diff.breaking, false);
  assert.deepEqual(diff.added, ['HOST_API_VERSION']);
});

test('treats removed exports and changed members as breaking', () => {
  const removed = compareApiReports(base, base.replace(/export declare function[^\n]+\n/, ''));
  assert.equal(removed.breaking, true);
  assert.deepEqual(removed.removed, ['defineSpec']);
  const changed = compareApiReports(base, base.replace('title: string;', 'title: number;'));
  assert.equal(changed.breaking, true);
  assert.deepEqual(changed.changedLines, ['title: string;']);
});

test('ignores documentation-only edits when classifying', () => {
  const documented = base.replace(
    '    id: string;',
    '    /** Stable identifier. */\n    id: string;',
  );
  assert.equal(compareApiReports(documented, base).breaking, false);
});

const component = `export interface CardProps {
    readonly title: string;
}
export declare function Card({ title }: CardProps): JSX.Element;
export declare function Table({ rows, label, }: {
    readonly rows: readonly string[];
    readonly label: string;
}): JSX.Element;
`;

test('treats a new optional prop of a destructuring component as additive', () => {
  const next = component
    .replace('readonly title: string;', 'readonly title: string;\n    readonly level?: number;')
    .replace('Card({ title }: CardProps)', 'Card({ title, level }: CardProps)')
    .replace(
      'readonly label: string;',
      "readonly label: string;\n    readonly wrap?: boolean;\n    readonly 'aria-label'?: string;",
    )
    .replace(
      'Table({ rows, label, }: {',
      "Table({ rows, label, wrap, 'aria-label': aria, ...rest }: {",
    );
  const diff = compareApiReports(component, next);
  assert.equal(diff.breaking, false);
  assert.deepEqual(diff.changedLines, []);
});

test('still flags a changed props type behind a destructured parameter', () => {
  const retyped = compareApiReports(
    component,
    component.replace('Card({ title }: CardProps)', 'Card({ title }: OtherProps)'),
  );
  assert.equal(retyped.breaking, true);
  const narrowed = compareApiReports(
    component,
    component.replace('readonly label: string;', 'readonly label: number;'),
  );
  assert.deepEqual(narrowed.changedLines, ['readonly label: string;']);
});

test('flags a newly destructured required prop on an inline-typed component', () => {
  const diff = compareApiReports(
    component,
    component
      .replace('Table({ rows, label, }: {', 'Table({ rows, label, title, }: {')
      .replace('readonly label: string;', 'readonly label: string;\n    readonly title: string;'),
  );
  assert.equal(diff.breaking, true);
  assert.deepEqual(diff.changedLines, ['export declare function Table({ rows, label, }: {']);
});

test('flags a newly destructured required prop on an interface-typed component', () => {
  const diff = compareApiReports(
    component,
    component
      .replace('Card({ title }: CardProps)', 'Card({ title, subtitle }: CardProps)')
      .replace(
        'readonly title: string;',
        'readonly title: string;\n    readonly subtitle: string;',
      ),
  );
  assert.equal(diff.breaking, true);
});

test('lets a component destructure a prop its type already required', () => {
  const diff = compareApiReports(
    component,
    component.replace('Table({ rows, label, }: {', 'Table({ label, rows, }: {'),
  );
  assert.equal(diff.breaking, false);
  const required = compareApiReports(
    component.replace('Table({ rows, label, }: {', 'Table({ rows, }: {'),
    component,
  );
  assert.equal(required.breaking, false);
});

test('every SDK export ships a declaration the lock can read', () => {
  const sdk = JSON.parse(readFileSync(new URL('../packages/sdk/package.json', import.meta.url)));
  assert.deepEqual(undeclaredExports(sdk), []);
  assert.deepEqual(
    undeclaredExports({
      exports: {
        './course-new': './course/course-new.mjs',
        './typed': { types: './dist/typed.d.ts', import: './dist/typed.js' },
        './course-pages': './course/course-pages.mjs',
      },
    }),
    ['./course-new (./course/course-new.mjs): add ./course/course-new.d.mts'],
  );
});
