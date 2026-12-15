import { useMemo } from 'react';
import {
  buildProblemIllustration,
  type ProblemIllustrationAccent,
  type ProblemIllustrationCard,
  type ProblemIllustrationSpec,
} from '@/lib/canvas/problemIllustration';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import './problem-illustration.css';

type CardRole = 'input' | 'step' | 'output';

function GalleryStackLayers() {
  return (
    <>
      <span
        aria-hidden
        className="problem-illustration-gallery__layer problem-illustration-gallery__layer--far"
      />
      <span
        aria-hidden
        className="problem-illustration-gallery__layer problem-illustration-gallery__layer--near"
      />
    </>
  );
}

function IllustrationCard({
  card,
  accent,
  role,
}: {
  card: ProblemIllustrationCard;
  accent: ProblemIllustrationAccent;
  role: CardRole;
}) {
  return (
    <article
      className={`problem-illustration-card is-${accent} is-${role}`}
      aria-label={`${card.eyebrow}: ${card.label}. ${card.detail}`}
    >
      <span className="problem-illustration-card__glyph" aria-hidden="true">
        {card.glyph}
      </span>
      <span className="problem-illustration-card__copy">
        <small>{card.eyebrow}</small>
        <strong>{card.label}</strong>
        <em>{card.detail}</em>
      </span>
    </article>
  );
}

function GalleryStackCard({
  card,
  accent,
  role,
  index,
}: {
  card: ProblemIllustrationCard;
  accent: ProblemIllustrationAccent;
  role: CardRole;
  index: number;
}) {
  return (
    <div
      className="problem-illustration-gallery__stack"
      style={{ animationDelay: `${index * 48}ms` }}
    >
      <GalleryStackLayers />
      <IllustrationCard card={card} accent={accent} role={role} />
    </div>
  );
}

function FlowConnector({ index }: { index: number }) {
  return (
    <div
      className="problem-illustration-gallery__connector"
      aria-hidden="true"
      style={{ animationDelay: `${index * 48 + 24}ms` }}
    >
      <span className="problem-illustration-gallery__connector-line" />
      <span className="problem-illustration-gallery__connector-arrow" />
    </div>
  );
}

function IllustrationGallery({ spec, title }: { spec: ProblemIllustrationSpec; title: string }) {
  let connectorIndex = 0;

  return (
    <div
      className="problem-illustration-gallery__scroll nowheel"
      role="group"
      aria-label={`${title} concept flow`}
    >
      <GalleryStackCard card={spec.input} accent={spec.accent} role="input" index={0} />

      <FlowConnector index={connectorIndex++} />

      <section
        className={`problem-illustration-cluster is-${spec.accent}`}
        aria-label={`Working state: ${spec.pattern}`}
      >
        <header className="problem-illustration-cluster__header">
          <span>Working state</span>
          <strong>{spec.pattern}</strong>
          <small>{spec.caption}</small>
        </header>

        <div className="problem-illustration-gallery__steps">
          {/* Eyebrows repeat across steps, so the index disambiguates the key. */}
          {spec.steps.map((step, index) => (
            <div key={`${index}-${step.eyebrow}`}>
              {index > 0 ? <FlowConnector index={connectorIndex++} /> : null}
              <GalleryStackCard card={step} accent={spec.accent} role="step" index={index + 1} />
            </div>
          ))}
        </div>
      </section>

      <FlowConnector index={connectorIndex++} />

      <GalleryStackCard
        card={spec.output}
        accent={spec.accent}
        role="output"
        index={spec.steps.length + 1}
      />
    </div>
  );
}

export function ProblemIllustrationPanelBody() {
  const { item, plugin } = useCanvasStatic();
  const resolvedItem = useMemo(
    () => ({ ...item, difficulty: item.difficulty ?? plugin.meta.difficulty }),
    [item, plugin.meta.difficulty],
  );
  const spec = useMemo(() => buildProblemIllustration(resolvedItem), [resolvedItem]);

  if (!spec || plugin.meta.designHybrid) return null;

  return (
    <figure className={`problem-illustration is-${spec.accent} nodrag nowheel nopan`}>
      <IllustrationGallery spec={spec} title={item.title} />
      <figcaption className="problem-illustration__footer">
        <span>
          <small>Concept gallery</small>
          <strong>{spec.pattern}</strong>
        </span>
        <span>
          <small>{item.difficulty ?? plugin.meta.difficulty}</small>
          <strong>{item.title}</strong>
        </span>
      </figcaption>
    </figure>
  );
}
