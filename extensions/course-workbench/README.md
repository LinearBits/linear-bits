# @linearbits/ext-course-workbench

**Course Workbench** platform module for LinearBits built on `@linearbits/sdk`, `react`, and `lucide-react`.

## Surfaces contributed

- Interactive course calculators & reference tools
- Spaced-repetition flashcards, glossary, and cheatsheet viewer
- Studio drawer (`ext-course-workbench-studio`), Canvas panel (`ext-course-workbench-panel`), and workspace page (`/erp/course-workbench`)

## Verification

```bash
npm run typecheck -w @linearbits/ext-course-workbench
npm test -w @linearbits/ext-course-workbench
npm run build -w @linearbits/ext-course-workbench
```

## Package source

The [AGPL-3.0-or-later license](LICENSE) and [attribution notice](NOTICE) accompany the TypeScript in `src/`. To rebuild a standalone tarball, extract it, install its peer dependencies and TypeScript, then run `npx tsc -p tsconfig.build.json` and `node dist/add-import-extensions.mjs dist`. The workspace build uses the same helper from the repository root.
