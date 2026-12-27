# Templates

One template model for every LinearBits app. A template is any JSON value, from a message to a form's
values, whose strings may hold variables. Variables fill themselves from what the app already knows, and
the person only answers the rest.

| Import                            | Holds                                                                                                                |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `@linearbits/shared/templates`    | The language, typed variables, search, and turning finished text into a template. No React                           |
| `@linearbits/shared/templates/ui` | Gallery, fill-in form, live preview, and the two "Save as template" dialogs                                          |
| `@/lib/templates` (web host)      | `useTemplateLibrary`: the person's own templates, stars, recent use, and remembered answers, synced to their account |

## The language

| Write                                                                          | Get                                                      |
| ------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `{{company}}`                                                                  | The value                                                |
| `{{contact \| first}}`, `{{day \| date: "full"}}`, `{{price \| money: "EGP"}}` | The value, shaped. `TEMPLATE_FILTERS` lists every filter |
| `{{contact \| default: "there"}}`                                              | A fallback, which also makes the variable optional       |
| `{{#if day}} … {{else}} … {{/if}}`                                             | Text shown only when there is a value                    |
| `{{#if tone is "warm"}} … {{/if}}`                                             | Text for one answer; `is not` reverses it                |
| `[[your own detail]]`                                                          | A variable named by its label. Older Jobs text uses this |
| `\{{name}}`                                                                    | The tag itself, unfilled                                 |

A gap renders as `[[Label]]`. Keep that: the Jobs server refuses to save or send text that still has one.
Pass `escape` when the result becomes HTML; it covers the values and the labels of gaps. Values are never read as template text.

## Variables

```ts
const variables: TemplateVariable[] = [
  { key: 'role', label: 'Job title', sources: ['jobTitle'], placeholder: 'Product designer' },
  { key: 'reply_by', label: 'Reply by', type: 'date', defaultValue: '@today+3b' },
  {
    key: 'tone',
    label: 'Tone',
    type: 'choice',
    defaultValue: 'plain',
    options: [
      { value: 'plain', label: 'Plain' },
      { value: 'warm', label: 'Warm' },
    ],
  },
  { key: 'sign_off', label: 'Sign-off', remember: true, defaultValue: 'Best regards' },
];
```

- Describe the variables that need a type, a default or ready answers. The rest are worked out from their
  names (`inferTemplateVariable`), which gives them an example and quick picks.
- A value comes from what was typed, then the app's `context`, then last time, then `defaultValue`.
- Moving defaults: `@today`, `@today+7d` (also `w`, `m`, `y`, and `b` for working days), `@tomorrow`,
  `@next:monday`, `@now`, `@now+30`, the names `@month`, `@quarter` and `@year`, and the edges
  `@weekStart`, `@weekEnd`, `@monthStart`, `@monthEnd`, `@quarterStart`, `@quarterEnd`, `@yearStart`
  and `@yearEnd`. Names and edges take the same offset (`@monthEnd+1m`), and a day can carry a time
  (`@today+1dT09:00`). `resolveDynamicText` also fills them inside a text: `Stock count {{@month}}`.
- **Never default a fact about a person or a deal**, such as a salary, a result or a start date. Leave it
  empty with a `placeholder`, so it cannot be sent by accident.
- **`remember` is only for facts about the writer**, such as a sign-off. A remembered client name would
  reach the wrong person. `useTemplateDraft` keeps every other answer in the template it was typed in.
- `options` may be moving values. Leave the label out and it reads "In a week" or "End of month".
- Ready answers that nobody wrote are worked out from the label alone, and only when the label names one
  thing: "Team" offers departments, "Team priority" does not.
- Turning finished text into a template never keeps a name, an address, a link or an amount as the
  example of the new blank.

## Use it

```tsx
const { templates, saved, stars, recent, answers, library } = useTemplateLibrary('jobs', 'outreach', BUILT_IN);
const draft = useTemplateDraft(template, { context, remembered: answers });

<TemplateGallery templates={templates} savedIds={new Set(saved.map((item) => item.id))} … />
<TemplateFields variables={draft.variables} resolved={draft.resolved} onChange={draft.setValue} … />
<TemplateText segments={draft.segments(template.payload.body)} />
// draft.unfinished is empty → library.markUsed(template.id, draft.values); send(draft.render());
```

- `TemplateEditorDialog` writes a text template. Give it finished text and `known` values, and it offers to
  turn them, and any dates, amounts, links and names, into variables.
- `RecordTemplateDialog` keeps a filled-in form: the person picks which values stay.
- Offer **Save as template** beside every place people write the same thing twice.
- After `library.remove(id)`, show an Undo toast that calls the function it returns.

Each surface keeps up to 60 templates. The account store takes 32 KB in one value, so a long library is written
in up to six parts (`writing`, `writing.p2`, …). Two devices merge entry by entry, and the later change of each
entry wins. Guests keep theirs in the browser.

Settings → Templates lists what a person saved in every app, and moves templates between accounts as a file
(`templateFile`, `readTemplateFile`). A surface reads payloads that may come from such a file, so it checks the
shape before it uses one.
