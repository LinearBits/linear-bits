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

import {
  ApiGatewayShape,
  CdnEdgeShape,
  ClientShape,
  LoadBalancerShape,
  MobileAppShape,
  ServerShape,
} from './ideaSystemPrimitiveShapesA';
import {
  BadgedComponentShape,
  BlobStorageShape,
  SramChipShape,
  DatabaseShape,
  MicroserviceShape,
  QueueShape,
  ZoneBoxShape,
} from './ideaSystemPrimitiveShapesB';
import {
  SystemNodeAnnotationBadge,
  SystemSelectionBox,
  type ConnectionPort,
  type ResizeHandle,
} from './ideaSystemOverlays';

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
export type { ConnectionPort, ResizeHandle };

const h = React.createElement;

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
      coreShape = h(SramChipShape, { element });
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
