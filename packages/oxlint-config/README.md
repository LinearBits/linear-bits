# @linearbits/oxlint-config

The shared [oxlint](https://oxc.rs/docs/guide/usage/linter) configuration for LinearBits, with four rules of
its own.

This repository, Linear ERP, and Linear Jobs use it for fast checks. ESLint still covers import layers and
type-aware rules.

## Usage

Create `oxlint.config.mjs` in the repository root:

```js
import { createOxlintConfig } from './packages/oxlint-config/shared.mjs';

export default createOxlintConfig({
  extraIgnores: ['web/public/**'],
  extraRules: { 'no-console': 'warn' },
});
```

Then run it:

```bash
npm run oxlint
```

Both options are optional. Build output, coverage, generated files, and type declarations are always
ignored.

## Rules

| Rule                                           | What it reports                                                |
| ---------------------------------------------- | -------------------------------------------------------------- |
| `linearbits/no-re-export-all`                  | `export *` of values, which hurts tree shaking                 |
| `linearbits/no-await-before-copy-to-clipboard` | A clipboard write after an `await`. Safari blocks it           |
| `linearbits/require-explicit-tabindex`         | A raw `<button>` or `role="button"` element without `tabIndex` |
| `linearbits/lucide-icon-imports`               | A `lucide-react` icon imported without its `Icon` suffix       |

The four rules are warnings. The configuration also makes `no-debugger` and `no-var` errors, and
`eqeqeq` and `react/jsx-no-useless-fragment` warnings.

## Ratchet

[`ratchet-rules.json`](ratchet-rules.json) lists the rules whose counts may only go down. `npm run
lint:ratchet` compares the current counts with `.github/oxlint-rule-baselines.json` and fails if one grows.
[`@linearbits/arch-tools`](../arch-tools/README.md) runs the comparison.

## Add a rule

1. Write the rule in `rules/<name>.cjs`.
2. Register it in `plugin.cjs` and turn it on in `shared.mjs`.
3. Add cases to `__tests__/rules.test.mjs`.
4. To hold its count, add `linearbits(<name>)` to `ratchet-rules.json` and record a baseline.

```bash
npm test -w @linearbits/oxlint-config
```

## Exports

| Path                                      | Contents             |
| ----------------------------------------- | -------------------- |
| `@linearbits/oxlint-config`               | `createOxlintConfig` |
| `@linearbits/oxlint-config/plugin`        | The rule plugin      |
| `@linearbits/oxlint-config/ratchet-rules` | The ratchet list     |

The package is a private npm workspace and is not published to npm.

## License

[MIT](LICENSE)
