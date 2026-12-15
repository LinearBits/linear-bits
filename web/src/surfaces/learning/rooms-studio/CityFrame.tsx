import { useEffect, useRef, useState } from 'react';

/** The public Big O City's origin, when this build embeds it. */
export const BIG_O_CITY_ORIGIN = (import.meta.env.VITE_BIG_O_CITY_ORIGIN ?? '').replace(/\/$/, '');

function cityMessage(data: unknown): { readonly type?: unknown; readonly chamber?: unknown } {
  return typeof data === 'object' && data !== null ? data : {};
}

function showChamber(frame: HTMLIFrameElement | null, chamber: string, origin: string): void {
  frame?.contentWindow?.postMessage({ type: 'linearbits:city:select-room', chamber }, origin);
}

/**
 * The public Big O City in a frame. It is told which chamber to show and reports
 * the chamber the learner walks into; messages from any other window are ignored.
 */
export function CityFrame({
  origin,
  chamber,
  onChamber,
}: {
  readonly origin: string;
  readonly chamber: string;
  readonly onChamber: (chamber: string) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [initialChamber] = useState(chamber);
  const chamberRef = useRef(chamber);
  chamberRef.current = chamber;
  const onChamberRef = useRef(onChamber);
  onChamberRef.current = onChamber;

  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== origin || event.source !== frameRef.current?.contentWindow) return;
      const message = cityMessage(event.data);
      if (message.type === 'linearbits:city:ready') {
        showChamber(frameRef.current, chamberRef.current, origin);
      } else if (
        message.type === 'linearbits:city:chamber' &&
        typeof message.chamber === 'string'
      ) {
        onChamberRef.current(message.chamber);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin]);

  useEffect(() => showChamber(frameRef.current, chamber, origin), [origin, chamber]);

  return (
    <iframe
      ref={frameRef}
      className="rooms-studio__city-frame"
      src={`${origin}/?embed=1&palace=big-o-city&chamber=${encodeURIComponent(initialChamber)}`}
      title="Big O City 3D room"
      referrerPolicy="origin"
      loading="eager"
      onLoad={() => showChamber(frameRef.current, chamberRef.current, origin)}
    />
  );
}
