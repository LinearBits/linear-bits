import React, { memo } from 'react';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  scaled,
  systemTextScale,
  type SystemDesignElement,
} from './ideaSystemModel';
import { chipHeaderStrip, ioPins, shapeLabel } from './ideaSystemPrimitiveShapesA';

const h = React.createElement;

export const MicroserviceShape = memo(function MicroserviceShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const color = '#059669';
  const cy = height / 2 + 6;
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--microservice' },
    ioPins(width, height, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 7,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    chipHeaderStrip(width, color, 'SERVICE'),
    h('polygon', {
      points: `16,${cy - 8} 23,${cy - 4} 23,${cy + 4} 16,${cy + 8} 9,${cy + 4} 9,${cy - 4}`,
      fill: color,
      fillOpacity: 0.16,
      stroke: color,
      strokeWidth: 1.4,
    }),
    shapeLabel(element, cy, 8),
  );
});

export const QueueShape = memo(function QueueShape({ element }: { element: SystemDesignElement }) {
  const { width, height } = element;
  const stroke = DEFAULT_PRIMITIVE_CONFIGS[element.type]?.accentColor ?? '#f59e0b';
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--queue' },
    ioPins(width, height, stroke),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 7,
      fill: 'var(--panel)',
      stroke,
      strokeWidth: 1.8,
    }),
    chipHeaderStrip(width, stroke, element.type === 'event-stream' ? 'KAFKA LOG' : 'FIFO QUEUE'),
    h('line', {
      x1: width * 0.25,
      y1: 16,
      x2: width * 0.25,
      y2: height,
      stroke,
      strokeWidth: 1.2,
      strokeDasharray: '2 2',
      opacity: 0.7,
    }),
    h('line', {
      x1: width * 0.5,
      y1: 16,
      x2: width * 0.5,
      y2: height,
      stroke,
      strokeWidth: 1.2,
      strokeDasharray: '2 2',
      opacity: 0.7,
    }),
    h('line', {
      x1: width * 0.75,
      y1: 16,
      x2: width * 0.75,
      y2: height,
      stroke,
      strokeWidth: 1.2,
      strokeDasharray: '2 2',
      opacity: 0.7,
    }),
    h('path', {
      d: `M ${width - 11} ${height / 2 + 2} l 5 3.5 l -5 3.5`,
      fill: 'none',
      stroke,
      strokeWidth: 1.8,
      strokeLinecap: 'round',
    }),
    shapeLabel(element, height / 2 + 6),
  );
});

export const DatabaseShape = memo(function DatabaseShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const stroke = DEFAULT_PRIMITIVE_CONFIGS[element.type]?.accentColor ?? '#3b82f6';
  const ry = Math.min(14, height * 0.17);
  const rx = width / 2 - 2;
  const cx = width / 2;
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--db' },
    ioPins(width, height, stroke),
    h('path', {
      d: `M 2 ${ry} L 2 ${height - ry} A ${rx} ${ry} 0 0 0 ${width - 2} ${height - ry} L ${width - 2} ${ry} Z`,
      fill: 'var(--panel)',
      stroke,
      strokeWidth: 1.8,
    }),
    h('ellipse', {
      cx,
      cy: ry,
      rx,
      ry,
      fill: stroke,
      fillOpacity: 0.2,
      stroke,
      strokeWidth: 1.8,
    }),
    h('circle', { cx: width - 12, cy: ry, r: 2.2, fill: stroke }),
    h('path', {
      d: `M 2 ${ry + (height - 2 * ry) * 0.35} A ${rx} ${ry} 0 0 0 ${width - 2} ${ry + (height - 2 * ry) * 0.35}`,
      fill: 'none',
      stroke,
      strokeWidth: 1.2,
      strokeDasharray: '3 3',
      opacity: 0.75,
    }),
    h('path', {
      d: `M 2 ${ry + (height - 2 * ry) * 0.68} A ${rx} ${ry} 0 0 0 ${width - 2} ${ry + (height - 2 * ry) * 0.68}`,
      fill: 'none',
      stroke,
      strokeWidth: 1.2,
      strokeDasharray: '3 3',
      opacity: 0.75,
    }),
    shapeLabel(element, height / 2 + 5),
  );
});

export const BlobStorageShape = memo(function BlobStorageShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const color = '#ea580c';
  const inset = 8;
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--blob' },
    ioPins(width, height, color),
    h('polygon', {
      points: `2,9 ${width - 2},9 ${width - inset},${height - 2} ${inset},${height - 2}`,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    h('ellipse', {
      cx: width / 2,
      cy: 9,
      rx: width / 2 - 2,
      ry: 7,
      fill: color,
      fillOpacity: 0.2,
      stroke: color,
      strokeWidth: 1.8,
    }),
    shapeLabel(element, height / 2 + 5),
  );
});

export const SramChipShape = memo(function SramChipShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const color = '#f43f5e';
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--cache' },
    h('rect', {
      x: 4,
      y: 0,
      width: width - 8,
      height,
      rx: 6,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    chipHeaderStrip(width - 4, color, 'SRAM CACHE'),
    h('rect', {
      x: 8,
      y: 17,
      width: width - 16,
      height: Math.max(12, height - 21),
      rx: 3,
      fill: color,
      fillOpacity: 0.08,
    }),
    h('rect', { x: 0, y: 10, width: 4, height: 5, rx: 1, fill: color }),
    h('rect', { x: 0, y: height / 2 - 2.5, width: 4, height: 5, rx: 1, fill: color }),
    h('rect', { x: 0, y: height - 15, width: 4, height: 5, rx: 1, fill: color }),
    h('rect', { x: width - 4, y: 10, width: 4, height: 5, rx: 1, fill: color }),
    h('rect', { x: width - 4, y: height / 2 - 2.5, width: 4, height: 5, rx: 1, fill: color }),
    h('rect', { x: width - 4, y: height - 15, width: 4, height: 5, rx: 1, fill: color }),
    shapeLabel(element, height / 2 + 6),
  );
});

export const ZoneBoxShape = memo(function ZoneBoxShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height, label } = element;
  const ts = systemTextScale(element);
  const pillW = Math.min(width - 14, scaled(Math.max(82, label.length * 6.5 + 20), ts));
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--zone' },
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 9,
      fill: '#64748b',
      fillOpacity: 0.045,
      stroke: '#64748b',
      strokeWidth: 1.6,
      strokeDasharray: '6 4',
    }),
    h('rect', {
      x: 8,
      y: 6,
      width: pillW,
      height: scaled(18, ts),
      rx: scaled(4.5, ts),
      fill: 'var(--panel)',
      stroke: '#64748b',
      strokeWidth: 1.2,
    }),
    h(
      'text',
      {
        x: 8 + scaled(7, ts),
        y: 6 + scaled(9.5, ts),
        textAnchor: 'start',
        dominantBaseline: 'middle',
        fontSize: String(scaled(9.8, ts)),
        fontWeight: '700',
        fill: 'var(--text-2)',
      },
      label,
    ),
  );
});

export const BadgedComponentShape = memo(function BadgedComponentShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height, type } = element;
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;
  const color = cfg.accentColor;
  const isDashed = type === 'serverless';
  return h(
    'g',
    { className: `idea-sketch__sys-shape idea-sketch__sys-shape--${type}` },
    ioPins(width, height, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 6.5,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
      strokeDasharray: isDashed ? '5 3' : undefined,
    }),
    chipHeaderStrip(width, color, cfg.category),
    // Subtle hardware telemetry micro-bars on left edge
    h('rect', {
      x: 6,
      y: height - 9,
      width: Math.min(28, Math.max(10, width * 0.22)),
      height: 2.5,
      rx: 1.2,
      fill: color,
      opacity: 0.35,
    }),
    h('rect', {
      x: width - Math.min(24, Math.max(8, width * 0.18)) - 6,
      y: height - 9,
      width: Math.min(24, Math.max(8, width * 0.18)),
      height: 2.5,
      rx: 1.2,
      fill: color,
      opacity: 0.25,
    }),
    shapeLabel(element, height / 2 + 6),
  );
});
