# @linearbits/maybe-turbo

A small command that runs a workspace script through [Turborepo](https://turborepo.com), unless Turborepo
is already running it.

A script that calls `turbo run` starts a second Turborepo process when Turborepo itself runs that script.
`maybe-turbo` checks for `TURBO_HASH` or `TURBO_INVOCATION_DIR` first and avoids the nested run.

## Usage

```text
maybe-turbo <task> [turbo arguments] -- <command> [arguments]
```

In a workspace's `package.json`:

```json
{
  "scripts": {
    "typecheck": "maybe-turbo typecheck -- tsc --noEmit -p tsconfig.json"
  }
}
```

| Where it runs    | What it does                    |
| ---------------- | ------------------------------- |
| Your shell       | `npx turbo run typecheck`       |
| Inside Turborepo | `tsc --noEmit -p tsconfig.json` |

The command after `--` is required in both cases. The exit code is the exit code of the process that ran,
or 2 for a usage error.

The package is a private npm workspace with one file,
[`bin/maybe-turbo.mjs`](bin/maybe-turbo.mjs). It needs no build.

## License

[AGPL-3.0-or-later](LICENSE)
