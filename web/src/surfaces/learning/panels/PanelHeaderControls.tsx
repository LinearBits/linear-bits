import { PauseIcon, PlayIcon } from 'lucide-react';

import {
  useCanvasFrame,
  useCanvasStatic,
  PanelHeaderAction,
  PanelHeaderMeta,
  nodeIconGlyph,
} from '@/surfaces/collaboration/canvas';
import { AnimationInputSelect } from './visualize/AnimationInputSelect';
import { useVizTransportUi } from './visualize/vizTransportUi';
/** Live step counter for a node header — its own frame-subscribing leaf so it can
 *  update on every step without re-rendering the whole node. */
export function HeaderStep() {
  const { player } = useCanvasFrame();
  return (
    <PanelHeaderMeta
      className="panel-header-step mr-0.5 text-[0.625rem] leading-none"
      aria-label="current step"
    >
      {player.total > 0 ? player.index + 1 : 0}/{player.total}
    </PanelHeaderMeta>
  );
}

export function HeaderPlay() {
  const { player } = useCanvasFrame();
  const transportUi = useVizTransportUi();
  return (
    <PanelHeaderAction
      variant="primary"
      active={!player.isPlaying}
      title={player.isPlaying ? 'pause' : 'play'}
      onClick={() => {
        // Reveal the inline transport while keeping this header control.
        transportUi?.pin();
        player.togglePlay();
      }}
    >
      {player.isPlaying ? (
        <PauseIcon className={nodeIconGlyph} />
      ) : (
        <PlayIcon className={nodeIconGlyph} />
      )}
    </PanelHeaderAction>
  );
}

/** Example-input dropdown for a visualize node: picking one re-records the replay. */
export function HeaderInputSelect() {
  const { plugin, inputId, setInputId, customInput } = useCanvasStatic();
  if (plugin.meta.designHybrid || plugin.meta.static) return null;
  return (
    <AnimationInputSelect
      className="anim-input-select--header"
      inputs={plugin.inputs}
      value={inputId}
      custom={customInput != null}
      onChange={setInputId}
    />
  );
}
