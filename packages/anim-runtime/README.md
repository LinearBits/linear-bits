# `@linear-anim/runtime`

Shared visualization and step-player runtime for Linear Pad algorithm plugins and course packs. Licensed under **MIT** (`LICENSE`).

## Entrypoints

| Import path                           | Purpose                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `@linear-anim/runtime`                | `definePlugin`, trace player primitives, board helpers, and prep utilities |
| `@linear-anim/runtime/core/types`     | `ProblemPlugin`, `CanvasMode`, and step trace contracts                    |
| `@linear-anim/runtime/core/usePlayer` | Frame playback hook (`usePlayer`)                                          |
| `@linear-anim/runtime/board`          | Interactive 2D/structured board surfaces                                   |
| `@linear-anim/runtime/viz`            | Reusable array, pointer, tree, graph, and matrix visualization primitives  |
| `@linear-anim/runtime/effects`        | Declarative step transition and highlight effects                          |

The Linear Pad platform's _Extending Linear Pad_ guide (section 1, "Add a problem") covers scaffolding new algorithm visualizations. Source and releases: <https://github.com/LinearBits/linear-runtime>.
