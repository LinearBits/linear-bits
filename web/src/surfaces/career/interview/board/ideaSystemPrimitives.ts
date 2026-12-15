import React, { memo } from 'react';
import {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  DEFAULT_PRIMITIVE_CONFIGS,
  DEFAULT_SKETCH_SIZE,
  MAX_COMMENTS_PER_NODE,
  MAX_LABEL_LENGTH,
  MAX_SYSTEM_ELEMENTS,
  MAX_SYSTEM_VERSIONS,
  MIN_SKETCH_SIZE,
  SYSTEM_ELEMENT_ID_REGEX,
  SYSTEM_NODE_NOTE_TAGS,
  SYSTEM_NODE_NOTE_TAG_MAP,
  SYSTEM_PANEL_WIDTH,
  SYSTEM_PRIMITIVE_GROUPS,
  SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  badgeTransform,
  createSystemElement,
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  encodeSystemVersions,
  hasSystemNodeAnnotations,
  isSystemNodeNoteTag,
  isSystemPrimitiveType,
  openSystemNodeCommentCount,
  sanitizeSystemElement,
  sanitizeSystemNodeComment,
  scaled,
  screenToVirtual,
  systemElementsBounds,
  systemTextScale,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from './ideaSystemModel';
import { renderSystemElementSvg } from './ideaSystemSvg';
import { SystemPanel } from './IdeaSystemPanel';

export {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  DEFAULT_PRIMITIVE_CONFIGS,
  DEFAULT_SKETCH_SIZE,
  MAX_COMMENTS_PER_NODE,
  MAX_LABEL_LENGTH,
  MAX_SYSTEM_ELEMENTS,
  MAX_SYSTEM_VERSIONS,
  MIN_SKETCH_SIZE,
  SYSTEM_ELEMENT_ID_REGEX,
  SYSTEM_NODE_NOTE_TAGS,
  SYSTEM_NODE_NOTE_TAG_MAP,
  SYSTEM_PANEL_WIDTH,
  SYSTEM_PRIMITIVE_GROUPS,
  SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  SystemPanel,
  createSystemElement,
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  encodeSystemVersions,
  hasSystemNodeAnnotations,
  isSystemNodeNoteTag,
  isSystemPrimitiveType,
  openSystemNodeCommentCount,
  renderSystemElementSvg,
  sanitizeSystemElement,
  sanitizeSystemNodeComment,
  screenToVirtual,
  systemElementsBounds,
  systemTextScale,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
};

/* =========================================================================
   React SVG Shape Components — Compact "Hardware & Precision Chip" Aesthetic
   ========================================================================= */

const h = React.createElement;

/** A component's centred title, sized to the component (`systemTextScale`). */
function shapeLabel(element: SystemDesignElement, y: number, offsetX = 0) {
  return h(
    'text',
    {
      x: element.width / 2 + offsetX,
      y,
      textAnchor: 'middle',
      dominantBaseline: 'middle',
      fontSize: String(scaled(10.5, systemTextScale(element))),
      fontWeight: '650',
      fill: 'var(--text)',
      style: { letterSpacing: '-0.01em' },
    },
    element.label,
  );
}

/** Tactile hardware I/O micro-pins on left and right edges of a module. */
function ioPins(width: number, height: number, color: string) {
  const cy = Math.round(height / 2);
  return h('path', {
    d: `M -2.2 ${cy - 5} h 2.5 v 10 h -2.5 Z M ${width - 0.3} ${cy - 5} h 2.5 v 10 h -2.5 Z`,
    fill: color,
    opacity: 0.72,
  });
}

/** Top precision header strip with telemetry bar & glowing status LEDs. */
function chipHeaderStrip(width: number, color: string, _tag: string) {
  return h(
    React.Fragment,
    null,
    h('rect', {
      x: 3,
      y: 3,
      width: Math.max(8, width - 6),
      height: 12,
      rx: 3.5,
      fill: color,
      fillOpacity: 0.15,
    }),
    h('path', {
      d: `M 8 9 H ${Math.max(12, Math.min(34, width - 22))}`,
      stroke: color,
      strokeWidth: 2,
      strokeLinecap: 'round',
      opacity: 0.65,
    }),
    h('circle', {
      cx: width - 15,
      cy: 9,
      r: 1.8,
      fill: color,
      opacity: 0.45,
    }),
    h('circle', {
      cx: width - 9,
      cy: 9,
      r: 2.4,
      fill: color,
    }),
  );
}

const ClientShape = memo(function ClientShape({ element }: { element: SystemDesignElement }) {
  const { width, height } = element;
  const color = '#0284c7';
  const screenH = Math.max(20, height - 11);
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--client' },
    ioPins(width, screenH, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height: screenH,
      rx: 6,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    h('rect', {
      x: 3.5,
      y: 3.5,
      width: Math.max(10, width - 7),
      height: 10,
      rx: 2.5,
      fill: color,
      fillOpacity: 0.14,
    }),
    h('circle', { cx: 8.5, cy: 8.5, r: 1.7, fill: '#f43f5e' }),
    h('circle', { cx: 13.5, cy: 8.5, r: 1.7, fill: '#f59e0b' }),
    h('circle', { cx: 18.5, cy: 8.5, r: 1.7, fill: '#10b981' }),
    h('path', {
      d: `M ${Math.max(24, width - 26)} 8.5 H ${width - 8}`,
      stroke: color,
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      opacity: 0.55,
    }),
    h('path', {
      d: `M ${width / 2 - 5} ${screenH} v 6 h 10 v -6 Z`,
      fill: 'var(--text-3)',
      opacity: 0.55,
    }),
    h('rect', {
      x: width / 2 - 15,
      y: screenH + 6,
      width: 30,
      height: 3,
      rx: 1.2,
      fill: 'var(--text-3)',
      opacity: 0.65,
    }),
    shapeLabel(element, screenH / 2 + 6),
  );
});

const MobileAppShape = memo(function MobileAppShape({ element }: { element: SystemDesignElement }) {
  const { width, height } = element;
  const color = '#0ea5e9';
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--mobile' },
    ioPins(width, height, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 10,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    h('rect', {
      x: 4,
      y: 8,
      width: Math.max(10, width - 8),
      height: Math.max(12, height - 16),
      rx: 5,
      fill: color,
      fillOpacity: 0.09,
    }),
    h('rect', {
      x: width / 2 - 10,
      y: 3.5,
      width: 20,
      height: 2.5,
      rx: 1.2,
      fill: color,
      opacity: 0.7,
    }),
    h('rect', {
      x: width / 2 - 12,
      y: height - 5,
      width: 24,
      height: 2,
      rx: 1,
      fill: color,
      opacity: 0.65,
    }),
    shapeLabel(element, height / 2 + 2),
  );
});

const CdnEdgeShape = memo(function CdnEdgeShape({ element }: { element: SystemDesignElement }) {
  const { width, height } = element;
  const color = '#06b6d4';
  const r = Math.min(11, Math.min(width, height) * 0.24);
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--cdn' },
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
    chipHeaderStrip(width, color, 'EDGE POP'),
    h('circle', {
      cx: 18,
      cy: height / 2 + 5,
      r,
      fill: color,
      fillOpacity: 0.12,
      stroke: color,
      strokeWidth: 1.3,
    }),
    h('ellipse', {
      cx: 18,
      cy: height / 2 + 5,
      rx: r * 0.5,
      ry: r,
      fill: 'none',
      stroke: color,
      strokeWidth: 1.1,
    }),
    shapeLabel(element, height / 2 + 6, 8),
  );
});

const LoadBalancerShape = memo(function LoadBalancerShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const color = DEFAULT_PRIMITIVE_CONFIGS[element.type]?.accentColor ?? '#6366f1';
  const r = Math.min(16, height / 2);
  const midY = height / 2 + 3;
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--lb' },
    ioPins(width, height, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: r,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.9,
    }),
    chipHeaderStrip(width, color, element.type === 'reverse-proxy' ? 'PROXY' : 'L7 BALANCER'),
    h('circle', { cx: 14, cy: midY, r: 3.5, fill: color }),
    h('path', {
      d: `M 18 ${midY} C 32 ${midY}, 38 ${midY - 10}, ${width - 12} ${midY - 10}`,
      fill: 'none',
      stroke: color,
      strokeWidth: 1.3,
      opacity: 0.65,
    }),
    h('path', {
      d: `M 18 ${midY} L ${width - 12} ${midY}`,
      fill: 'none',
      stroke: color,
      strokeWidth: 1.3,
      opacity: 0.45,
    }),
    h('path', {
      d: `M 18 ${midY} C 32 ${midY}, 38 ${midY + 10}, ${width - 12} ${midY + 10}`,
      fill: 'none',
      stroke: color,
      strokeWidth: 1.3,
      opacity: 0.65,
    }),
    shapeLabel(element, midY + 1, 6),
  );
});

const ApiGatewayShape = memo(function ApiGatewayShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const { width, height } = element;
  const color = '#4f46e5';
  const cut = 8;
  const poly = `${cut},0 ${width - cut},0 ${width},${cut} ${width},${height - cut} ${width - cut},${height} ${cut},${height} 0,${height - cut} 0,${cut}`;
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--apigw' },
    ioPins(width, height, color),
    h('polygon', {
      points: poly,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    chipHeaderStrip(width, color, 'GATEWAY'),
    h('line', {
      x1: 11,
      y1: 17,
      x2: 11,
      y2: height - 6,
      stroke: color,
      strokeWidth: 1.5,
      strokeDasharray: '2.5 2.5',
    }),
    h('line', {
      x1: width - 11,
      y1: 17,
      x2: width - 11,
      y2: height - 6,
      stroke: color,
      strokeWidth: 1.5,
      strokeDasharray: '2.5 2.5',
    }),
    shapeLabel(element, height / 2 + 6),
  );
});

const ServerShape = memo(function ServerShape({ element }: { element: SystemDesignElement }) {
  const { width, height } = element;
  const color = DEFAULT_PRIMITIVE_CONFIGS[element.type]?.accentColor ?? '#10b981';
  const unitH = Math.max(10, (height - 24) / 2);
  return h(
    'g',
    { className: 'idea-sketch__sys-shape idea-sketch__sys-shape--server' },
    ioPins(width, height, color),
    h('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 6,
      fill: 'var(--panel)',
      stroke: color,
      strokeWidth: 1.8,
    }),
    chipHeaderStrip(width, color, element.type === 'container' ? 'K8S POD' : 'COMPUTE'),
    h('rect', {
      x: 4,
      y: 17,
      width: width - 8,
      height: unitH,
      rx: 2.5,
      fill: color,
      fillOpacity: 0.08,
      stroke: 'var(--border)',
      strokeWidth: 0.9,
    }),
    h('circle', { cx: 10, cy: 17 + unitH / 2, r: 2.2, fill: color }),
    h('rect', {
      x: 4,
      y: 19 + unitH,
      width: width - 8,
      height: unitH,
      rx: 2.5,
      fill: color,
      fillOpacity: 0.08,
      stroke: 'var(--border)',
      strokeWidth: 0.9,
    }),
    h('circle', { cx: 10, cy: 19 + unitH * 1.5, r: 2.2, fill: color }),
    shapeLabel(element, height / 2 + 7, 4),
  );
});

const MicroserviceShape = memo(function MicroserviceShape({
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

const QueueShape = memo(function QueueShape({ element }: { element: SystemDesignElement }) {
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

const DatabaseShape = memo(function DatabaseShape({ element }: { element: SystemDesignElement }) {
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

const BlobStorageShape = memo(function BlobStorageShape({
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

const CacheShape = memo(function CacheShape({ element }: { element: SystemDesignElement }) {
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

const ZoneBoxShape = memo(function ZoneBoxShape({ element }: { element: SystemDesignElement }) {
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

const BadgedComponentShape = memo(function BadgedComponentShape({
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

export const SystemElementShape = memo(function SystemElementShape({
  element,
}: {
  element: SystemDesignElement;
}) {
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[element.type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;
  const isZone = element.type === 'zone-box';
  const replicas = !isZone && element.replicas && element.replicas > 1 ? element.replicas : 1;
  const ts = systemTextScale(element);

  let coreShape: React.ReactElement;
  switch (element.type) {
    case 'client':
      coreShape = h(ClientShape, { element });
      break;
    case 'mobile-app':
      coreShape = h(MobileAppShape, { element });
      break;
    case 'cdn':
      coreShape = h(CdnEdgeShape, { element });
      break;
    case 'load-balancer':
    case 'reverse-proxy':
      coreShape = h(LoadBalancerShape, { element });
      break;
    case 'api-gateway':
      coreShape = h(ApiGatewayShape, { element });
      break;
    case 'server':
    case 'container':
      coreShape = h(ServerShape, { element });
      break;
    case 'microservice':
      coreShape = h(MicroserviceShape, { element });
      break;
    case 'queue':
    case 'event-stream':
      coreShape = h(QueueShape, { element });
      break;
    case 'database':
    case 'nosql-db':
    case 'timeseries-db':
      coreShape = h(DatabaseShape, { element });
      break;
    case 'blob-storage':
      coreShape = h(BlobStorageShape, { element });
      break;
    case 'cache':
      coreShape = h(CacheShape, { element });
      break;
    case 'zone-box':
      return h(ZoneBoxShape, { element });
    default:
      coreShape = h(BadgedComponentShape, { element });
      break;
  }

  const telemetryParts: string[] = [];
  if (element.protocol) telemetryParts.push(element.protocol);
  if (element.qps) telemetryParts.push(element.qps);
  if (element.latency) telemetryParts.push(element.latency);
  const telemetryLine = telemetryParts.join(' · ').slice(0, 30);

  const statusColor =
    element.status === 'down' || element.status === 'spof'
      ? '#e11d48'
      : element.status === 'degraded'
        ? '#f59e0b'
        : null;

  return h(
    'g',
    { className: 'idea-sketch__sys-shape-composite' },
    // 3D Stacked Replica Shadow Silhouette when replicas > 1
    replicas > 2
      ? h('rect', {
          x: 5,
          y: -5,
          width: element.width,
          height: element.height,
          rx: 6.5,
          fill: 'var(--panel)',
          stroke: cfg.accentColor,
          strokeWidth: 1.2,
          opacity: 0.38,
          pointerEvents: 'none',
        })
      : null,
    replicas > 1
      ? h('rect', {
          x: 2.5,
          y: -2.5,
          width: element.width,
          height: element.height,
          rx: 6.5,
          fill: 'var(--panel)',
          stroke: cfg.accentColor,
          strokeWidth: 1.4,
          opacity: 0.62,
          pointerEvents: 'none',
        })
      : null,
    // Fault / SPOF / Degraded warning ring
    statusColor
      ? h('rect', {
          x: -2.5,
          y: -2.5,
          width: element.width + 5,
          height: element.height + 5,
          rx: 8,
          fill: 'none',
          stroke: statusColor,
          strokeWidth: 2,
          strokeDasharray: '4 2.5',
          pointerEvents: 'none',
        })
      : null,
    coreShape,
    // SubLabel tech stack subtitle
    element.subLabel
      ? h(
          'text',
          {
            x: element.width / 2,
            y: element.height / 2 + 6 + scaled(10, ts),
            textAnchor: 'middle',
            dominantBaseline: 'middle',
            fontSize: String(scaled(7.6, ts)),
            fontWeight: '550',
            fill: 'var(--text-3)',
            pointerEvents: 'none',
            style: { userSelect: 'none' },
          },
          element.subLabel.slice(0, 26),
        )
      : null,
    // Bottom Micro-Telemetry Bezel (protocol · qps · latency)
    telemetryLine
      ? h(
          'g',
          {
            className: 'idea-sketch__sys-telemetry-bezel',
            'data-testid': `sys-node-telemetry-${element.id}`,
            pointerEvents: 'none',
          },
          h('rect', {
            x: 6,
            y: element.height - scaled(13, ts),
            width: Math.max(24, element.width - 12),
            height: scaled(10.5, ts),
            rx: scaled(3, ts),
            fill: cfg.accentColor,
            fillOpacity: 0.12,
          }),
          h(
            'text',
            {
              x: element.width / 2,
              y: element.height - scaled(7.5, ts),
              textAnchor: 'middle',
              dominantBaseline: 'middle',
              fontSize: String(scaled(6.8, ts)),
              fontWeight: '700',
              fill: 'var(--text-2)',
              style: { fontFamily: 'var(--font-mono, monospace)', userSelect: 'none' },
            },
            telemetryLine,
          ),
        )
      : null,
    // Replica Count Badge (×N) at top-left
    replicas > 1
      ? h(
          'g',
          {
            className: 'idea-sketch__sys-replica-badge',
            'data-testid': `sys-node-replicas-${element.id}`,
            transform: badgeTransform(2, ts),
            pointerEvents: 'none',
          },
          h('rect', {
            x: 0,
            y: 0,
            width: replicas >= 10 ? 25 : 21,
            height: 13,
            rx: 6.5,
            fill: cfg.accentColor,
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
          }),
          h(
            'text',
            {
              x: replicas >= 10 ? 12.5 : 10.5,
              y: 7,
              textAnchor: 'middle',
              dominantBaseline: 'middle',
              fontSize: '7.2',
              fontWeight: '750',
              fill: '#ffffff',
              style: { userSelect: 'none' },
            },
            `×${replicas}`,
          ),
        )
      : null,
    // Operational Status Pill when degraded / spof / down
    statusColor
      ? h(
          'g',
          {
            className: 'idea-sketch__sys-status-badge',
            'data-testid': `sys-node-status-${element.id}`,
            transform: badgeTransform(replicas > 1 ? 2 + scaled(24, ts) : 2, ts),
            pointerEvents: 'none',
          },
          h('rect', {
            x: 0,
            y: 0,
            width: 30,
            height: 13,
            rx: 6.5,
            fill: statusColor,
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
          }),
          h(
            'text',
            {
              x: 15,
              y: 7,
              textAnchor: 'middle',
              dominantBaseline: 'middle',
              fontSize: '6.8',
              fontWeight: '800',
              fill: '#ffffff',
              style: { userSelect: 'none' },
            },
            element.status === 'degraded' ? 'WARN' : element.status === 'down' ? 'DOWN' : 'SPOF',
          ),
        )
      : null,
    // Lock Indicator when locked
    element.locked
      ? h(
          'text',
          {
            x: element.width - scaled(10, ts),
            y: element.height - scaled(6, ts),
            textAnchor: 'middle',
            dominantBaseline: 'middle',
            fontSize: String(scaled(8, ts)),
            pointerEvents: 'none',
            'data-testid': `sys-node-locked-${element.id}`,
          },
          '🔒',
        )
      : null,
  );
});

/* =========================================================================
   Interactive SVG Node Note & Comment Pill Badge
   ========================================================================= */

interface SystemNodeAnnotationBadgeProps {
  element: SystemDesignElement;
  isSelected: boolean;
  isActiveNote: boolean;
  readOnly: boolean;
  onOpenNote?: ((elementId: string, e: React.MouseEvent) => void) | undefined;
}

const SystemNodeAnnotationBadge = memo(function SystemNodeAnnotationBadge({
  element,
  isSelected,
  isActiveNote,
  readOnly,
  onOpenNote,
}: SystemNodeAnnotationBadgeProps) {
  const hasAnnotations = hasSystemNodeAnnotations(element);
  if (!hasAnnotations && (readOnly || !onOpenNote)) return null;

  const openComments = openSystemNodeCommentCount(element);
  const totalComments = element.comments?.length ?? 0;
  const hasNote = Boolean(element.note && element.note.trim().length > 0);
  const tagCfg = element.noteTag
    ? SYSTEM_NODE_NOTE_TAG_MAP[element.noteTag]
    : hasAnnotations
      ? SYSTEM_NODE_NOTE_TAG_MAP.info
      : null;

  let badgeLabel = '+ Note';
  if (hasAnnotations) {
    const prefix = tagCfg ? tagCfg.shortLabel : 'NOTE';
    if (openComments > 0) {
      badgeLabel = `${prefix} · ${openComments}`;
    } else if (totalComments > 0) {
      badgeLabel = `${prefix} · ✓`;
    } else {
      badgeLabel = prefix;
    }
  }

  const badgeW = Math.max(36, badgeLabel.length * 5.2 + 12);
  const badgeX = Math.max(2, element.width - badgeW + 4);
  const badgeY = -10;
  const fillColor = tagCfg ? tagCfg.color : isActiveNote ? '#2563eb' : '#334155';
  const noteSnippet = hasNote ? element.note!.trim().slice(0, 26) : '';

  return h(
    React.Fragment,
    null,
    h(
      'g',
      {
        className: `idea-sketch__sys-note-badge nodrag ${hasAnnotations ? 'idea-sketch__sys-note-badge--populated' : ''} ${isSelected ? 'idea-sketch__sys-note-badge--selected' : ''} ${isActiveNote ? 'idea-sketch__sys-note-badge--active' : ''}`,
        'data-testid': `sys-node-note-badge-${element.id}`,
        role: 'button',
        tabIndex: -1,
        'aria-label': `Notes and comments for ${element.label}`,
        transform: `translate(${badgeX}, ${badgeY})`,
        style: { cursor: 'pointer', pointerEvents: 'all' },
        onPointerDown: (e: React.PointerEvent) => {
          e.stopPropagation();
        },
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          onOpenNote?.(element.id, e);
        },
      },
      h(
        'title',
        null,
        hasAnnotations
          ? `${element.label}${hasNote ? ` — ${element.note}` : ''}${openComments > 0 ? ` (${openComments} open comment${openComments === 1 ? '' : 's'})` : ''}`
          : `Add note or comment on ${element.label}`,
      ),
      h('rect', {
        x: 0,
        y: 0,
        width: badgeW,
        height: 15,
        rx: 7.5,
        fill: fillColor,
        stroke: 'var(--panel)',
        strokeWidth: 1.4,
      }),
      h(
        'text',
        {
          x: badgeW / 2,
          y: 8,
          textAnchor: 'middle',
          dominantBaseline: 'middle',
          fontSize: '7.5',
          fontWeight: '700',
          fill: '#ffffff',
          style: { letterSpacing: '0.03em', userSelect: 'none' },
        },
        badgeLabel,
      ),
    ),
    // Compact inline architectural spec callout strip under the node when a note is present
    hasNote
      ? h(
          'g',
          {
            className: 'idea-sketch__sys-note-strip nodrag',
            'data-testid': `sys-node-note-strip-${element.id}`,
            transform: `translate(2, ${element.height + 3})`,
            style: { cursor: 'pointer', pointerEvents: 'all' },
            onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
            onClick: (e: React.MouseEvent) => {
              e.stopPropagation();
              onOpenNote?.(element.id, e);
            },
          },
          h('rect', {
            x: 0,
            y: 0,
            width: Math.max(48, Math.min(element.width - 4, noteSnippet.length * 4.8 + 14)),
            height: 13,
            rx: 4,
            fill: 'var(--panel)',
            stroke: fillColor,
            strokeWidth: 1,
            opacity: 0.95,
          }),
          h(
            'text',
            {
              x: 6,
              y: 7,
              dominantBaseline: 'middle',
              fontSize: '7.5',
              fontWeight: '600',
              fill: 'var(--text-2)',
            },
            element.note!.trim().length > 26 ? `${noteSnippet}…` : noteSnippet,
          ),
        )
      : null,
  );
});

/* =========================================================================
   System Selection Box & Transform Handles
   ========================================================================= */

export type ResizeHandle = 'nw' | 'ne' | 'se' | 'sw';
export type ConnectionPort = 'top' | 'right' | 'bottom' | 'left';

interface SystemSelectionBoxProps {
  element: SystemDesignElement;
  onResizePointerDown?:
    | ((e: React.PointerEvent, handle: ResizeHandle, element: SystemDesignElement) => void)
    | undefined;
  onConnectPointerDown?:
    | ((e: React.PointerEvent, port: ConnectionPort, element: SystemDesignElement) => void)
    | undefined;
}

const SystemSelectionBox = memo(function SystemSelectionBox({
  element,
  onResizePointerDown,
  onConnectPointerDown,
}: SystemSelectionBoxProps) {
  const { width, height } = element;
  return h(
    'g',
    { className: 'idea-sketch__sys-selection' },
    h('rect', {
      x: -3,
      y: -3,
      width: width + 6,
      height: height + 6,
      rx: 6,
      fill: 'none',
      stroke: 'var(--idea-accent)',
      strokeWidth: 1.8,
      strokeDasharray: '5 3',
      pointerEvents: 'none',
    }),
    // Corner Resize Handles
    h('circle', {
      cx: -3,
      cy: -3,
      r: 4.5,
      fill: 'var(--panel)',
      stroke: 'var(--idea-accent)',
      strokeWidth: 1.5,
      'data-handle': 'nw',
      style: { cursor: 'nwse-resize', pointerEvents: 'all' },
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation();
        onResizePointerDown?.(e, 'nw', element);
      },
    }),
    h('circle', {
      cx: width + 3,
      cy: -3,
      r: 4.5,
      fill: 'var(--panel)',
      stroke: 'var(--idea-accent)',
      strokeWidth: 1.5,
      'data-handle': 'ne',
      style: { cursor: 'nesw-resize', pointerEvents: 'all' },
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation();
        onResizePointerDown?.(e, 'ne', element);
      },
    }),
    h('circle', {
      cx: -3,
      cy: height + 3,
      r: 4.5,
      fill: 'var(--panel)',
      stroke: 'var(--idea-accent)',
      strokeWidth: 1.5,
      'data-handle': 'sw',
      style: { cursor: 'nesw-resize', pointerEvents: 'all' },
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation();
        onResizePointerDown?.(e, 'sw', element);
      },
    }),
    h('circle', {
      cx: width + 3,
      cy: height + 3,
      r: 4.5,
      fill: 'var(--panel)',
      stroke: 'var(--idea-accent)',
      strokeWidth: 1.5,
      'data-handle': 'se',
      style: { cursor: 'nwse-resize', pointerEvents: 'all' },
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation();
        onResizePointerDown?.(e, 'se', element);
      },
    }),
    // Mid-Edge Quick-Connect Ports (for dragging arrows to other components)
    onConnectPointerDown
      ? h(
          React.Fragment,
          null,
          h('circle', {
            cx: width / 2,
            cy: -6,
            r: 4,
            fill: 'var(--idea-accent)',
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
            'data-connect-port': 'top',
            style: { cursor: 'crosshair', pointerEvents: 'all' },
            onPointerDown: (e: React.PointerEvent) => {
              e.stopPropagation();
              onConnectPointerDown(e, 'top', element);
            },
          }),
          h('circle', {
            cx: width + 6,
            cy: height / 2,
            r: 4,
            fill: 'var(--idea-accent)',
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
            'data-connect-port': 'right',
            style: { cursor: 'crosshair', pointerEvents: 'all' },
            onPointerDown: (e: React.PointerEvent) => {
              e.stopPropagation();
              onConnectPointerDown(e, 'right', element);
            },
          }),
          h('circle', {
            cx: width / 2,
            cy: height + 6,
            r: 4,
            fill: 'var(--idea-accent)',
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
            'data-connect-port': 'bottom',
            style: { cursor: 'crosshair', pointerEvents: 'all' },
            onPointerDown: (e: React.PointerEvent) => {
              e.stopPropagation();
              onConnectPointerDown(e, 'bottom', element);
            },
          }),
          h('circle', {
            cx: -6,
            cy: height / 2,
            r: 4,
            fill: 'var(--idea-accent)',
            stroke: 'var(--panel)',
            strokeWidth: 1.2,
            'data-connect-port': 'left',
            style: { cursor: 'crosshair', pointerEvents: 'all' },
            onPointerDown: (e: React.PointerEvent) => {
              e.stopPropagation();
              onConnectPointerDown(e, 'left', element);
            },
          }),
        )
      : null,
  );
});

/* =========================================================================
   System Elements SVG Layer
   ========================================================================= */

export interface SystemElementsLayerProps {
  elements: readonly SystemDesignElement[];
  selectedId: string | null;
  selectedIds?: ReadonlySet<string> | undefined;
  activeNoteElementId?: string | null | undefined;
  linterHighlightIds?: ReadonlySet<string> | undefined;
  chaosFaultIds?: ReadonlySet<string> | undefined;
  trafficSimActive?: boolean | undefined;
  onSelect: (id: string | null) => void;
  onPointerDown: (e: React.PointerEvent, element: SystemDesignElement) => void;
  onDoubleClick: (e: React.MouseEvent, element: SystemDesignElement) => void;
  onResizePointerDown?:
    | ((e: React.PointerEvent, handle: ResizeHandle, element: SystemDesignElement) => void)
    | undefined;
  onConnectPointerDown?:
    | ((e: React.PointerEvent, port: ConnectionPort, element: SystemDesignElement) => void)
    | undefined;
  onOpenNote?: ((elementId: string, e: React.MouseEvent) => void) | undefined;
  onHoverElement?: ((elementId: string | null) => void) | undefined;
  readOnly?: boolean;
  drawing?: boolean;
}

export const SystemElementsLayer = memo(function SystemElementsLayer({
  elements,
  selectedId,
  selectedIds,
  activeNoteElementId = null,
  linterHighlightIds,
  chaosFaultIds,
  trafficSimActive = false,
  onSelect,
  onPointerDown,
  onDoubleClick,
  onResizePointerDown,
  onConnectPointerDown,
  onOpenNote,
  onHoverElement,
  readOnly = false,
  drawing = false,
}: SystemElementsLayerProps) {
  if (!elements || elements.length === 0) return null;

  // Render `zone-box` boundary elements behind regular components so components inside zones are always clickable
  const ordered = [...elements].sort(
    (a, b) => (a.type === 'zone-box' ? -1 : 0) - (b.type === 'zone-box' ? -1 : 0),
  );

  return h(
    'g',
    {
      className: `sketch-elements idea-sketch__system-layer ${trafficSimActive ? 'idea-sketch__system-layer--simulating' : ''}`,
      style: { pointerEvents: drawing ? 'none' : undefined },
    },
    ordered.map((elem) => {
      const isSelected = elem.id === selectedId || (selectedIds?.has(elem.id) ?? false);
      const isAnnotated = hasSystemNodeAnnotations(elem);
      const isLintFlagged = linterHighlightIds?.has(elem.id) ?? false;
      const isChaosFault = chaosFaultIds?.has(elem.id) ?? false;
      const cfg = DEFAULT_PRIMITIVE_CONFIGS[elem.type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;
      return h(
        'g',
        {
          key: elem.id,
          className: `sys-element nodrag idea-sketch__sys-elem ${isSelected ? 'idea-sketch__sys-elem--selected' : ''} ${isAnnotated ? 'idea-sketch__sys-elem--annotated' : ''} ${isLintFlagged ? 'idea-sketch__sys-elem--lint-warn' : ''} ${isChaosFault ? 'idea-sketch__sys-elem--chaos-fault' : ''}`,
          'data-element-id': elem.id,
          'data-element-type': elem.type,
          'data-annotated': isAnnotated || undefined,
          'data-lint-flagged': isLintFlagged || undefined,
          transform: `translate(${elem.x}, ${elem.y})`,
          onPointerDown: (e: React.PointerEvent) => {
            if (readOnly || drawing) return;
            e.stopPropagation();
            onSelect(elem.id);
            onPointerDown(e, elem);
          },
          onClick: (e: React.MouseEvent) => {
            if (readOnly || drawing) return;
            e.stopPropagation();
            onSelect(elem.id);
          },
          onDoubleClick: (e: React.MouseEvent) => {
            if (readOnly || drawing) return;
            e.stopPropagation();
            onDoubleClick(e, elem);
          },
          onMouseEnter: () => onHoverElement?.(elem.id),
          onMouseLeave: () => onHoverElement?.(null),
          style: {
            cursor: readOnly
              ? 'default'
              : elem.locked
                ? 'not-allowed'
                : isSelected
                  ? 'move'
                  : 'pointer',
          },
        },
        // Linter SPOF / Bottleneck highlight ring
        isLintFlagged
          ? h('rect', {
              x: -4,
              y: -4,
              width: elem.width + 8,
              height: elem.height + 8,
              rx: 9,
              fill: 'rgba(245, 158, 11, 0.08)',
              stroke: '#f59e0b',
              strokeWidth: 2.2,
              strokeDasharray: '5 3',
              className: 'idea-sketch__sys-lint-ring',
              pointerEvents: 'none',
            })
          : null,
        // Chaos fault blast-radius ring
        isChaosFault
          ? h('rect', {
              x: -5,
              y: -5,
              width: elem.width + 10,
              height: elem.height + 10,
              rx: 10,
              fill: 'rgba(225, 29, 72, 0.12)',
              stroke: '#e11d48',
              strokeWidth: 2.4,
              strokeDasharray: '4 2',
              className: 'idea-sketch__sys-chaos-ring',
              pointerEvents: 'none',
            })
          : null,
        h(SystemElementShape, { element: elem }),
        // Animated I/O traffic pulse beacons when traffic simulator is running
        trafficSimActive && elem.type !== 'zone-box'
          ? h(
              'g',
              {
                className: 'idea-sketch__sys-traffic-pulse',
                'data-testid': `sys-node-traffic-pulse-${elem.id}`,
                pointerEvents: 'none',
              },
              h('circle', {
                cx: -1,
                cy: Math.round(elem.height / 2),
                r: 3.2,
                fill: cfg.accentColor,
                className: 'idea-sketch__traffic-dot idea-sketch__traffic-dot--in',
              }),
              h('circle', {
                cx: elem.width + 1,
                cy: Math.round(elem.height / 2),
                r: 3.2,
                fill: cfg.accentColor,
                className: 'idea-sketch__traffic-dot idea-sketch__traffic-dot--out',
              }),
            )
          : null,
        isSelected
          ? h(SystemSelectionBox, {
              element: elem,
              onResizePointerDown: elem.locked ? undefined : onResizePointerDown,
              onConnectPointerDown,
            })
          : null,
        h(SystemNodeAnnotationBadge, {
          element: elem,
          isSelected,
          isActiveNote: activeNoteElementId === elem.id,
          readOnly,
          onOpenNote,
        }),
      );
    }),
  );
});
