import React, { memo } from 'react';
import {
  SYSTEM_NODE_NOTE_TAG_MAP,
  hasSystemNodeAnnotations,
  openSystemNodeCommentCount,
  type SystemDesignElement,
} from './ideaSystemModel';

const h = React.createElement;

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

export const SystemNodeAnnotationBadge = memo(function SystemNodeAnnotationBadge({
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

export const SystemSelectionBox = memo(function SystemSelectionBox({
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
