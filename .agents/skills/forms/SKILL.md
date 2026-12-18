---
name: forms
description: Standard React form validation using react-hook-form + zod via useZodForm across LinearBits web surfaces. Load before authoring or refactoring form state and validation.
---

# Forms Standard (`react-hook-form` + `zod`)

- Use `useZodForm(schema, { defaultValues })` from `@/lib/forms/useZodForm` for new forms so schema validation, touched/dirty tracking, and error messages stay consistent.
- Always supply defined `defaultValues` so inputs stay controlled from first render.
- Reset modal/drawer forms when closed (`form.reset(defaults)`).
- Lock submit buttons while `form.formState.isSubmitting` is true.
- Never mirror derived form state in `useState` — read `form.watch` / `form.formState`.
- Reuse `@linearbits/design` form controls, `EmptyState`, and `StatePanels` / `ErrorDisplay` helpers rather than inventing ad-hoc primitives.
