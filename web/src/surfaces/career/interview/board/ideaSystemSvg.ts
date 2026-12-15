import { escapeAttr } from './ideaHtmlEscape';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  SYSTEM_NODE_NOTE_TAG_MAP,
  hasSystemNodeAnnotations,
  openSystemNodeCommentCount,
  scaled,
  systemTextScale,
  type SystemDesignElement,
} from './ideaSystemModel';

/* =========================================================================
   Standalone SVG Generator for Exports
   ========================================================================= */

export function renderSystemElementSvg(elem: SystemDesignElement): string {
  const { id, type, x, y, width, height, label } = elem;
  const ts = systemTextScale(elem);
  const escapedLabel = label
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const escapedId = escapeAttr(id);
  const escapedType = escapeAttr(type);
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;

  let bodySvg = '';
  let textY = y + height / 2 + scaled(4, ts);

  switch (type) {
    case 'database':
    case 'nosql-db':
    case 'timeseries-db': {
      const ry = Math.min(16, height * 0.18);
      const rx = width / 2;
      const cx = x + rx;
      const topY = y + ry;
      const bottomY = y + height - ry;
      const stroke = cfg.accentColor;
      bodySvg = `
        <path d="M${x} ${topY} v${height - 2 * ry} a${rx} ${ry} 0 0 0 ${width} 0 v-${height - 2 * ry} Z" fill="#e0e7ff" stroke="${stroke}" stroke-width="2"/>
        <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="#c7d2fe" stroke="${stroke}" stroke-width="2"/>
        <path d="M${x} ${topY + (bottomY - topY) * 0.33} a${rx} ${ry} 0 0 0 ${width} 0" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="3 3"/>
        <path d="M${x} ${topY + (bottomY - topY) * 0.66} a${rx} ${ry} 0 0 0 ${width} 0" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="3 3"/>
        <circle cx="${x + width - 12}" cy="${topY}" r="2.5" fill="${stroke}"/>
      `;
      break;
    }
    case 'server':
    case 'container': {
      const slotHeight = Math.max(8, (height - 22) / 3);
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="#f1f5f9" stroke="${cfg.accentColor}" stroke-width="2"/>
        <rect x="${x + 5}" y="${y + 6}" width="${width - 10}" height="${slotHeight}" rx="2.5" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
        <circle cx="${x + width - 12}" cy="${y + 6 + slotHeight / 2}" r="2.8" fill="#10b981"/>
        <rect x="${x + 5}" y="${y + 10 + slotHeight}" width="${width - 10}" height="${slotHeight}" rx="2.5" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
        <circle cx="${x + width - 12}" cy="${y + 10 + slotHeight * 1.5}" r="2.8" fill="#10b981"/>
      `;
      break;
    }
    case 'queue':
    case 'event-stream': {
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="7" fill="#fef3c7" stroke="${cfg.accentColor}" stroke-width="2"/>
        <line x1="${x + width * 0.25}" y1="${y}" x2="${x + width * 0.25}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <line x1="${x + width * 0.5}" y1="${y}" x2="${x + width * 0.5}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <line x1="${x + width * 0.75}" y1="${y}" x2="${x + width * 0.75}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <path d="M${x + width - 12} ${y + height / 2 - 4} l6 4 l-6 4" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
      `;
      break;
    }
    case 'load-balancer':
    case 'api-gateway':
    case 'reverse-proxy': {
      const r = Math.min(18, height / 2);
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="#dcfce7" stroke="${cfg.accentColor}" stroke-width="2"/>
        <circle cx="${x + 18}" cy="${y + height / 2}" r="4.5" fill="${cfg.accentColor}"/>
        <path d="M${x + 25} ${y + height / 2} C${x + 44} ${y + height / 2}, ${x + 52} ${y + 13}, ${x + width - 13} ${y + 13}" fill="none" stroke="${cfg.accentColor}" stroke-width="1.5"/>
        <path d="M${x + 25} ${y + height / 2} L${x + width - 13} ${y + height / 2}" fill="none" stroke="${cfg.accentColor}" stroke-width="1.5"/>
        <path d="M${x + 25} ${y + height / 2} C${x + 44} ${y + height / 2}, ${x + 52} ${y + height - 13}, ${x + width - 13} ${y + height - 13}" fill="none" stroke="${cfg.accentColor}" stroke-width="1.5"/>
      `;
      break;
    }
    case 'cache': {
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="#fae8ff" stroke="#86198f" stroke-width="2"/>
        <rect x="${x + 7}" y="${y + 7}" width="${(width - 20) / 2}" height="${(height - 20) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 13 + (width - 20) / 2}" y="${y + 7}" width="${(width - 20) / 2}" height="${(height - 20) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 7}" y="${y + 13 + (height - 20) / 2}" width="${(width - 20) / 2}" height="${(height - 20) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 13 + (width - 20) / 2}" y="${y + 13 + (height - 20) / 2}" width="${(width - 20) / 2}" height="${(height - 20) / 2}" rx="2" fill="#f0abfc"/>
      `;
      break;
    }
    case 'client': {
      const screenH = height - 12;
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${screenH}" rx="5" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
        <rect x="${x + 5}" y="${y + 5}" width="${width - 10}" height="${screenH - 12}" rx="2" fill="#38bdf8"/>
        <path d="M${x + width / 2 - 7} ${y + screenH} v8 h14 v-8 Z" fill="#64748b"/>
        <rect x="${x + width / 2 - 14}" y="${y + screenH + 8}" width="28" height="3.5" rx="1" fill="#475569"/>
      `;
      break;
    }
    case 'zone-box': {
      textY = y + 6 + scaled(11, ts);
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="9" fill="#f8fafc" fill-opacity="0.55" stroke="#64748b" stroke-width="1.8" stroke-dasharray="7 4"/>
        <rect x="${x + 8}" y="${y + 6}" width="${Math.min(width - 16, scaled(Math.max(76, label.length * 6.8 + 18), ts))}" height="${scaled(18, ts)}" rx="${scaled(4, ts)}" fill="#e2e8f0"/>
      `;
      break;
    }
    default: {
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="#f8fafc" stroke="${cfg.accentColor}" stroke-width="2"/>
        <rect x="${x + 4}" y="${y + 4}" width="${Math.max(10, width - 8)}" height="10" rx="3" fill="${cfg.accentColor}" fill-opacity="0.2"/>
        <circle cx="${x + width - 10}" cy="${y + 9}" r="2.5" fill="${cfg.accentColor}"/>
      `;
      break;
    }
  }

  let annotationSvg = '';
  if (hasSystemNodeAnnotations(elem)) {
    const tagCfg = elem.noteTag
      ? SYSTEM_NODE_NOTE_TAG_MAP[elem.noteTag]
      : SYSTEM_NODE_NOTE_TAG_MAP.info;
    const openCount = openSystemNodeCommentCount(elem);
    const badgeText = escapeAttr(
      openCount > 0 ? `${tagCfg.shortLabel} · ${openCount}` : tagCfg.shortLabel,
    );
    annotationSvg = `
      <g class="sys-element-note-badge">
        <rect x="${x + width - 46}" y="${y - 8}" width="44" height="14" rx="7" fill="${tagCfg.color}"/>
        <text x="${x + width - 24}" y="${y + 1.5}" text-anchor="middle" font-family="sans-serif" font-size="8" font-weight="700" fill="#ffffff">${badgeText}</text>
      </g>
    `;
  }

  let telemetrySvg = '';
  if (type !== 'zone-box') {
    const parts: string[] = [];
    if (elem.protocol) parts.push(elem.protocol);
    if (elem.qps) parts.push(elem.qps);
    if (elem.latency) parts.push(elem.latency);
    if (parts.length > 0) {
      const teleText = escapeAttr(parts.join(' · ').slice(0, 32));
      telemetrySvg = `
        <text x="${x + width / 2}" y="${y + height - scaled(5, ts)}" text-anchor="middle" font-family="monospace, sans-serif" font-size="${scaled(7.5, ts)}" font-weight="600" fill="#475569">${teleText}</text>
      `;
    }
  }

  let subLabelSvg = '';
  if (elem.subLabel && type !== 'zone-box') {
    textY -= scaled(4, ts);
    const escapedSub = escapeAttr(elem.subLabel.slice(0, 36));
    subLabelSvg = `
      <text x="${x + width / 2}" y="${textY + scaled(11, ts)}" text-anchor="middle" font-family="sans-serif" font-size="${scaled(8, ts)}" font-weight="500" fill="#64748b">${escapedSub}</text>
    `;
  }

  let replicaSvg = '';
  if (elem.replicas && elem.replicas > 1 && type !== 'zone-box') {
    replicaSvg = `
      <rect x="${x + 4}" y="${y - scaled(8, ts)}" width="${scaled(26, ts)}" height="${scaled(13, ts)}" rx="${scaled(6.5, ts)}" fill="${cfg.accentColor}"/>
      <text x="${x + 4 + scaled(13, ts)}" y="${y + ts}" text-anchor="middle" font-family="sans-serif" font-size="${scaled(7.5, ts)}" font-weight="700" fill="#ffffff">×${elem.replicas}</text>
    `;
  }

  return `
    <g class="sys-element" data-element-id="${escapedId}" data-element-type="${escapedType}">
      ${bodySvg}
      <text x="${type === 'zone-box' ? x + 8 + scaled(8, ts) : x + width / 2}" y="${textY}" text-anchor="${type === 'zone-box' ? 'start' : 'middle'}" font-family="sans-serif" font-size="${scaled(11, ts)}" font-weight="600" fill="#1e293b">${escapedLabel}</text>
      ${subLabelSvg}
      ${telemetrySvg}
      ${replicaSvg}
      ${annotationSvg}
    </g>
  `.trim();
}
