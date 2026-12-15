import eslint from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Shared flat config for the workspace packages (`@linearbits/shared`,
 * `@linearbits/realtime`).
 *
 * Neither package had an ESLint config of any kind, so ~125 modules of shared
 * UI, API clients, and the collaborative-editing hooks — code every app in the
 * monorepo imports — were linted by nothing. The stale-closure rule in
 * particular matters more here than in an app: a bad dependency array in
 * `packages/realtime` reproduces in every consumer at once.
 *
 * This is a module rather than a `packages/eslint.config.js` because ESLint v9
 * resolves `files` globs relative to the config file that is actually loaded. A
 * config at `packages/` would match `packages/src/**`, a directory that does not
 * exist, and report a clean run over zero files. Each package therefore owns a
 * three-line `eslint.config.js` that re-exports this array, which puts the
 * config next to the `src` it describes.
 */
export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
  },
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'warn',
    },
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      // Kept in step with linear-learn's own base block so a file does not
      // change meaning when it moves between the app and a shared package.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      'prefer-const': 'off',
      'no-useless-escape': 'off',
      // The sanitizers in `@linearbits/shared` strip control characters on
      // purpose — `\x00-\x1f` in a character class is the rule they enforce, not
      // a typo. Every hit in these packages is one of those, so the rule only
      // has false positives to offer here.
      'no-control-regex': 'off',
      // Stale-closure risks fail the build, as they do in linear-learn. A
      // deliberate omission stays legal but needs an inline disable naming the
      // reason, so it is a reviewable decision rather than a default.
      'react-hooks/exhaustive-deps': 'error',
      'react-hooks/rules-of-hooks': 'error',
    },
  },
  {
    files: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}'],
    rules: {
      'no-console': 'off',
    },
  },
);
