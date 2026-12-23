import './memory-room-preview.css';

import { ImageOffIcon } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { memoryRoomPlateFallsBack, memoryRoomPlateImgAttrs } from '@/lib/memory/memoryRoomPlate';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEventHandler,
  type KeyboardEventHandler,
  type PointerEventHandler,
} from 'react';

export type MemoryRoomPreviewScene = Readonly<{
  id: string;
  title: string;
  sceneName: string;
  room: string;
  anchor: string;
  imageSrc: string | null;
}>;

type MemoryRoomPreviewTriggerProps = Readonly<{
  onPointerEnter: PointerEventHandler<HTMLButtonElement>;
  onPointerLeave: PointerEventHandler<HTMLButtonElement>;
  onPointerDown: PointerEventHandler<HTMLButtonElement>;
  onFocus: FocusEventHandler<HTMLButtonElement>;
  onBlur: FocusEventHandler<HTMLButtonElement>;
  onKeyDown: KeyboardEventHandler<HTMLButtonElement>;
}>;

export function useMemoryRoomPreview(): {
  visible: boolean;
  triggerProps: MemoryRoomPreviewTriggerProps;
  dismiss: () => void;
  suppressNextFocus: () => void;
} {
  const [hovered, setHovered] = useState(false);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [suppressed, setSuppressed] = useState(false);
  const pointerFocusRef = useRef(false);
  const suppressFocusRef = useRef(false);
  const suppressHoverRef = useRef(false);
  const pointerResetTimerRef = useRef<number | undefined>(undefined);
  const suppressResetTimerRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (pointerResetTimerRef.current) window.clearTimeout(pointerResetTimerRef.current);
      if (suppressResetTimerRef.current) window.clearTimeout(suppressResetTimerRef.current);
    },
    [],
  );

  // Both callbacks touch only refs and setState, so they are stable for the
  // lifetime of the hook. Callers put them in effect dependency arrays (the
  // dialogs close themselves from a document-level `pointerdown` listener) —
  // without the memo every render would tear down and re-add that listener.
  const dismiss = useCallback(() => {
    setHovered(false);
    setKeyboardFocused(false);
  }, []);

  const suppressNextFocus = useCallback(() => {
    suppressFocusRef.current = true;
    suppressHoverRef.current = true;
    setSuppressed(true);
    if (suppressResetTimerRef.current) window.clearTimeout(suppressResetTimerRef.current);
    suppressResetTimerRef.current = window.setTimeout(() => {
      suppressFocusRef.current = false;
      suppressHoverRef.current = false;
      setSuppressed(false);
      suppressResetTimerRef.current = undefined;
    }, 350);
    dismiss();
  }, [dismiss]);

  return {
    visible: !suppressed && (hovered || keyboardFocused),
    dismiss,
    suppressNextFocus,
    triggerProps: {
      onPointerEnter: (event) => {
        if (event.pointerType === 'mouse' && !suppressHoverRef.current) setHovered(true);
      },
      onPointerLeave: () => setHovered(false),
      onPointerDown: () => {
        pointerFocusRef.current = true;
        if (pointerResetTimerRef.current) window.clearTimeout(pointerResetTimerRef.current);
        pointerResetTimerRef.current = window.setTimeout(() => {
          pointerFocusRef.current = false;
          pointerResetTimerRef.current = undefined;
        }, 0);
      },
      onFocus: () => {
        if (suppressFocusRef.current) {
          suppressFocusRef.current = false;
          return;
        }
        if (pointerFocusRef.current) return;
        setKeyboardFocused(true);
      },
      onBlur: () => {
        setKeyboardFocused(false);
      },
      onKeyDown: (event) => {
        if (event.key === 'Escape') dismiss();
      },
    },
  };
}

export function MemoryRoomPreview({
  visible,
  scene,
}: {
  visible: boolean;
  scene: MemoryRoomPreviewScene;
}) {
  // The WebP preview first, then the original PNG, then the fallback panel.
  const [stage, setStage] = useState<'preview' | 'original' | 'failed'>('preview');

  useEffect(() => setStage('preview'), [scene.imageSrc]);
  const preview = memoryRoomPlateImgAttrs(scene.imageSrc, '220px');
  const imageFailed = !preview || stage === 'failed';

  if (!visible) return null;

  return (
    <span
      className="memory-room-preview"
      data-memory-room-preview={scene.id}
      data-image-state={imageFailed ? 'fallback' : 'ready'}
      aria-hidden="true"
    >
      <span className="memory-room-preview__art">
        {!imageFailed ? (
          <img
            key={stage}
            alt=""
            decoding="async"
            draggable={false}
            {...(stage === 'preview' ? preview : { src: scene.imageSrc ?? '' })}
            onError={() =>
              setStage(
                stage === 'preview' && memoryRoomPlateFallsBack(preview, scene.imageSrc)
                  ? 'original'
                  : 'failed',
              )
            }
          />
        ) : (
          <span className="memory-room-preview__fallback">
            <ImageOffIcon aria-hidden="true" />
            <small>Artwork unavailable</small>
          </span>
        )}
        {!imageFailed ? <ContentMark /> : null}
        <span className="memory-room-preview__room">{scene.room}</span>
      </span>
      <span className="memory-room-preview__copy">
        <small>Memory room preview</small>
        <strong>{scene.sceneName}</strong>
        <span>{scene.title}</span>
        <em>{scene.anchor}</em>
      </span>
    </span>
  );
}
