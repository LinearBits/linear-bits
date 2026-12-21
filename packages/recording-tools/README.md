# `@linearbits/recording-tools`

Shared React screen-annotation overlay (`RecordingTools`) and window event remote-control protocol (`useRecordingToolsRemote`) used by **LinearBits Creators** (`@linearbits/extension-creators` in `LinearBits/linear-browser-extension`) and **LinearBits Web** (`LinearBits/linear-bits`).

## Exports

- `@linearbits/recording-tools` — `RecordingTools` component and remote-control types/hooks
- `@linearbits/recording-tools/browser-media` — `createSpeechSession` and `createAudioMeter`, for speech recognition and a microphone level meter
- `@linearbits/recording-tools/remote` — `useRecordingToolsRemote`, command/state events, and shortcut helpers
- `@linearbits/recording-tools/recordingTools.css` — overlay stylesheet (for Shadow DOM injection or bundler import)

## Usage

```tsx
import { RecordingTools } from '@linearbits/recording-tools';
import '@linearbits/recording-tools/recordingTools.css';

export const Recorder = () => <RecordingTools showLauncher />;
```

`RecordingTools` takes `showLauncher`, `initialOpen`, `portalTarget` (where the overlay renders), and
`zoomTarget` (the element that region zoom scales). A separate control panel reads the overlay's state and
sends it commands with `useRecordingToolsRemote`.

The package is an npm workspace in this repository and is not published to npm. The host provides `react`,
`react-dom`, and `lucide-react`.

## Scripts

From the repository root:

```bash
npm run typecheck -w @linearbits/recording-tools
npm test -w @linearbits/recording-tools
npm run build -w @linearbits/recording-tools
```

## In Learn

Admin creators can open the lazy recording overlay from Learn routes. It keeps laser, screen
highlights, eraser, spotlight, and region zoom in a capture layer outside `#root`; zoom restores the
app transform when reset or navigation unmounts the overlay. Learn draws no capture launcher of its
own: the Chrome extension's off-page dock drives this overlay (Alt+Shift+R also toggles it). The
teleprompter renders on `<body>` (so region zoom never scales it) or, popped out, into a Document
Picture-in-Picture window through a portal; it drives the overlay over the event bus in
`@linearbits/recording-tools` (`packages/recording-tools/`) and hides the overlay's own panel while
attached. It supports a 0/3/5-second count-in, an exportable retake log, and a clean full-screen
view for OBS capture; the script outline links production cues directly to their transcript lines.
The pop-out also offers local Chrome tab/window capture with optional microphone mixing,
synchronized prompter playback, pause, automatic download on stop, and a second save action. A
whole-display capture includes the pop-out. The LinearBits Creators Chrome extension
(`../linear-browser-extension/extensions/creators/`) drives this overlay from an off-page dock and floating
prompter; its window, bridge, Picture-in-Picture and shortcut design is documented in [its
README](https://github.com/LinearBits/linear-browser-extension/blob/main/extensions/creators/README.md#architecture).
The recording overlay keeps bounded undo/redo history for marks, erasure, spotlight, clear, and
zoom; the prompter also has an adjustable transparent theme. Document Picture-in-Picture does not
guarantee a see-through operating-system window on every platform.

Licensed under [AGPL-3.0-or-later](LICENSE). See [NOTICE](NOTICE) for attribution.
