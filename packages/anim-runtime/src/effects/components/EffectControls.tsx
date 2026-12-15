/**
 * Effect control UI lives in the learning app (`web/src/effects`).
 * This runtime stub keeps `@linear-anim/runtime` free of learning-app UI deps
 * so the hub can import effects without the control panels.
 *
 * In DEV (e.g. hub preview), show a short placeholder so the empty slot is intentional.
 */
export function EffectControls(props: {
  effectId: string;
  data: unknown;
  onChange: (d: unknown) => void;
}) {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    const id = props.effectId?.trim() || '(none)';
    return (
      <p data-testid="effect-controls-stub" style={{ fontSize: 12, opacity: 0.8, margin: 0 }}>
        Effect controls for <code>{id}</code> live in the learning app
      </p>
    );
  }
  return null;
}
