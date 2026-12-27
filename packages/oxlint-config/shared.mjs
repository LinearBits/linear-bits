import { fileURLToPath } from 'node:url';

const pluginPath = fileURLToPath(new URL('./plugin.cjs', import.meta.url));

/**
 * Creates a shared oxlint configuration for LinearBits web apps and packages.
 * Complements ESLint's boundary/type-aware checks with fast Rust + custom JS rules.
 */
export function createOxlintConfig({ extraIgnores = [], extraRules = {} } = {}) {
  return {
    plugins: ['typescript', 'react', 'import', 'jsx-a11y'],
    categories: { correctness: 'off' },
    env: { browser: true, node: true, builtin: true },
    ignorePatterns: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/_generated/**',
      '**/.generated/**',
      '**/*.generated.ts',
      '**/*.d.ts',
      ...extraIgnores,
    ],
    jsPlugins: [{ name: 'linearbits', specifier: pluginPath }],
    options: {
      // ESLint (--max-warnings=0 with reportUnusedDisableDirectives: 'warn') owns
      // directive hygiene; oxlint lacks rules like react-hooks/exhaustive-deps and
      // misreports used ESLint directives.
      reportUnusedDisableDirectives: 'off',
    },
    rules: {
      'linearbits/no-re-export-all': 'warn',
      'linearbits/no-await-before-copy-to-clipboard': 'warn',
      'linearbits/require-explicit-tabindex': 'warn',
      'linearbits/lucide-icon-imports': 'warn',
      'no-debugger': 'error',
      'no-var': 'error',
      eqeqeq: ['warn', 'smart'],
      'react/jsx-no-useless-fragment': ['warn', { allowExpressions: true }],
      ...extraRules,
    },
  };
}
