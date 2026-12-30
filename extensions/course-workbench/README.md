# @linearbits/ext-course-workbench

Course Workbench collects the study material from every installed course pack: tools, flashcards, a glossary,
and a cheatsheet.

It is a front-end module built only on [`@linearbits/sdk`](../../packages/sdk/README.md), `react`, and
`lucide-react`, so it is a good example of a module with no backend.

## What it adds

- **Tools:** calculators and reference tools
- **Flashcards:** spaced repetition, so harder cards come back sooner
- **Glossary and cheatsheet:** from each course pack

Sort the glossary alphabetically, limit it to encyclopedia-linked terms or hide definitions to
practice recall. Search the cheatsheet, filter by content type and copy the visible material.

Use **Review later** to move a card to the end of the session without grading it. On the module
page, press **H** to reveal a hint. After finishing, **Review missed** starts a session containing
only the cards marked Again.

You can open it in three places:

| Place | Address or ID |
| --- | --- |
| Its own page | `/ext/course-workbench`, or `/erp/course-workbench` inside an ERP workspace |
| A drawer beside a problem or lesson | `ext-course-workbench-studio` |
| A panel on the canvas | `ext-course-workbench-panel` |

The module is on by default. Its flag is `ext_course_workbench_enabled`, and it turns off when Learn is off.

## Where the material comes from

The module reads course packs through `host.courseStudy`. A pack appears when it exports `./toolkit`,
`./flashcards`, `./glossary`, and `./cheatsheet`. With no pack installed, the page has no course material to
show. [Install and author external packs](../../docs/EXTENDING.md#6-install-and-author-external-packs)
explains the setup.

## Verification

```bash
npm run typecheck -w @linearbits/ext-course-workbench
npm test -w @linearbits/ext-course-workbench
npm run build -w @linearbits/ext-course-workbench
```

## Package source

The [AGPL-3.0-or-later license](LICENSE) and [attribution notice](NOTICE) accompany the TypeScript in `src/`. To rebuild a standalone tarball, extract it, install its peer dependencies and TypeScript, then run `npx tsc -p tsconfig.build.json` and `node dist/add-import-extensions.mjs dist`. The workspace build uses the same helper from the repository root.
