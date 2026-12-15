import './scene-art-photo.css';

export function PhotoSceneOverlay({
  cue,
  input,
  inputLabel = 'INPUT',
  apparatusLabel,
  cornerLabel,
}: Readonly<{
  cue: string;
  input?: readonly number[];
  inputLabel?: string;
  apparatusLabel?: { text: string; x: number; y: number };
  cornerLabel?: string;
}>) {
  return (
    <span
      className={`scene-book__photo-overlay${apparatusLabel ? ' scene-book__photo-overlay--apparatus' : ''}`}
      aria-hidden="true"
    >
      <span className="scene-book__photo-cue">{cue}</span>
      {input?.length ? (
        <span className="scene-book__photo-input">
          <span className="scene-book__photo-input-label">{inputLabel}</span>
          {input.map((value, index) => (
            <span className="scene-book__photo-input-tile" key={index}>
              {value}
            </span>
          ))}
        </span>
      ) : null}
      {apparatusLabel ? (
        <span
          className="scene-book__photo-apparatus"
          style={{ left: `${apparatusLabel.x}%`, top: `${apparatusLabel.y}%` }}
        >
          {apparatusLabel.text}
        </span>
      ) : null}
      {cornerLabel ? <span className="scene-book__photo-corner">{cornerLabel}</span> : null}
    </span>
  );
}
