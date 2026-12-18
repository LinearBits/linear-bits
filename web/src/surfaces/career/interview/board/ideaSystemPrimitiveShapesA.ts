import React, { memo } from 'react';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  scaled,
  systemTextScale,
  type SystemDesignElement,
} from './ideaSystemModel';

const h = React.createElement;

/** A component's centred title, sized to the component (`systemTextScale`). */
export function shapeLabel(element: SystemDesignElement, y: number, offsetX = 0) {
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
export function ioPins(width: number, height: number, color: string) {
  const cy = Math.round(height / 2);
  return h('path', {
    d: `M -2.2 ${cy - 5} h 2.5 v 10 h -2.5 Z M ${width - 0.3} ${cy - 5} h 2.5 v 10 h -2.5 Z`,
    fill: color,
    opacity: 0.72,
  });
}

/** Top precision header strip with telemetry bar & glowing status LEDs. */
export function chipHeaderStrip(width: number, color: string, _tag: string) {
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

export const ClientShape = memo(function ClientShape({
  element,
}: {
  element: SystemDesignElement;
}) {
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

export const MobileAppShape = memo(function MobileAppShape({
  element,
}: {
  element: SystemDesignElement;
}) {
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

export const CdnEdgeShape = memo(function CdnEdgeShape({
  element,
}: {
  element: SystemDesignElement;
}) {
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

export const LoadBalancerShape = memo(function LoadBalancerShape({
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

export const ApiGatewayShape = memo(function ApiGatewayShape({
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

export const ServerShape = memo(function ServerShape({
  element,
}: {
  element: SystemDesignElement;
}) {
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
