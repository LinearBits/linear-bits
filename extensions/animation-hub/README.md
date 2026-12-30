# @linearbits/ext-animation-hub

A studio for browsing, previewing, editing, and recording LinearBits algorithm animations.

[Open it](#open-it) · [Embed it](#embed-it) · [Layout](#layout) · [Verification](#verification)

It works on the animations in [`@linear-anim/animations`](../../packages/anim-animations/README.md) and plays
them with [`@linear-anim/runtime`](../../packages/anim-runtime/README.md).

## Open it

Start LinearBits with `make start`, sign in as an admin, and open
<http://localhost:4321/learn/animation-hub>. The command palette also lists **Open Animation Hub** for admins.

To write an animation, follow
[Add a problem, curated animation & variants](../../docs/EXTENDING.md#1-add-a-problem-curated-animation--variants).

## Embed it

The Learn app owns the route and passes in what the studio needs from the page. Every prop is optional:

```tsx
import { AnimationHub } from '@linearbits/ext-animation-hub/AnimationHub';

<AnimationHub onCrash={reportCrash} />;
```

| Prop | Purpose |
| --- | --- |
| `location` | Reads and updates the page address, where the studio keeps its filters |
| `onCrash` | Receives errors that a panel's error boundary catches |
| `onStaleChunkError` | Recovers when a new release removed a file that the page still needs |
| `toolbarHost` | Draws the toolbar in the host's header instead of below it |

[`AnimationHubRoute.tsx`](../../web/src/shell/routing/AnimationHubRoute.tsx) shows all of this in use.

| Export | Contents |
| --- | --- |
| `@linearbits/ext-animation-hub` | The module definition (`id: 'animation-hub'`) |
| `@linearbits/ext-animation-hub/AnimationHub` | The React component |

The package is private and ships as TypeScript source, so it has no build step.

## Layout

The gallery can sort by ID, jump to a page and return to the selected animation. Editor options remember wrapping, line numbers and fold controls. The frame inspector can compare the previous frame, compact the JSON and copy the current frame state.

| Path in `src/hub/` | Contents |
| --- | --- |
| `chrome/`, `dock/`, `panels/` | Toolbar, resizable layout, and side panels |
| `gallery/`, `preview/` | Animation browser and player |
| `model/`, `api/` | State and calls to the authoring API |
| `host/` | The props that connect to the host page |

## Verification

```bash
npm run check -w @linearbits/ext-animation-hub
```

This checks the module definition, the types, and the tests.

## License

[AGPL-3.0-or-later](LICENSE), with an [attribution notice](NOTICE).
