/**
 * The hover preview for a catalog item: a small mock-up of the card it adds,
 * with its name and description. Shared by the left dock and component search.
 */
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type { IdeaCatalogItem } from './ideaNodeCatalog';

/** The colour a note preset starts in, as a hex swatch (undefined when it has none). */
export function swatchFor(item: IdeaCatalogItem): string | undefined {
  if (item.action.type !== 'note' || !item.action.preset.color) return undefined;
  const color = item.action.preset.color;
  return IDEA_COLOR_OPTIONS.find((option) => option.id === color)?.hex;
}

function IdeaCatalogPreviewSvg({ item }: { item: IdeaCatalogItem }) {
  const kind =
    item.action.type === 'note'
      ? item.action.preset.kind
      : item.action.type === 'section'
        ? 'section'
        : 'action';
  const id = item.id;
  const swatch = swatchFor(item) ?? '#38bdf8';

  if (
    kind === 'ds-visualizer' ||
    id.includes('ds-visualizer') ||
    id.includes('tree') ||
    id.includes('graph')
  ) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <line
          x1="100"
          y1="18"
          x2="60"
          y2="44"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeDasharray="3 3"
        />
        <line x1="100" y1="18" x2="140" y2="44" stroke="#38bdf8" strokeWidth="2" />
        <line x1="60" y1="44" x2="40" y2="66" stroke="#64748b" strokeWidth="1.5" />
        <line x1="60" y1="44" x2="80" y2="66" stroke="#64748b" strokeWidth="1.5" />
        <line x1="140" y1="44" x2="120" y2="66" stroke="#64748b" strokeWidth="1.5" />
        <line x1="140" y1="44" x2="160" y2="66" stroke="#64748b" strokeWidth="1.5" />
        <circle cx="100" cy="18" r="11" fill="#0284c7" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="100" y="22" fill="#ffffff" fontSize="9" fontWeight="bold" textAnchor="middle">
          8
        </text>
        <circle cx="60" cy="44" r="9" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="60" y="47" fill="#e2e8f0" fontSize="8" fontWeight="bold" textAnchor="middle">
          3
        </text>
        <circle cx="140" cy="44" r="9" fill="#0284c7" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="140" y="47" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle">
          10
        </text>
        <circle cx="40" cy="66" r="6" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        <circle cx="80" cy="66" r="6" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        <circle cx="120" cy="66" r="6" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        <circle cx="160" cy="66" r="6" fill="#0f172a" stroke="#475569" strokeWidth="1" />
      </svg>
    );
  }

  if (
    kind === 'code' ||
    id.includes('code') ||
    id.includes('solution') ||
    id.includes('typescript')
  ) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <rect
          x="18"
          y="7"
          width="164"
          height="62"
          rx="6"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="1"
        />
        <circle cx="28" cy="16" r="2.5" fill="#ef4444" />
        <circle cx="35" cy="16" r="2.5" fill="#f59e0b" />
        <circle cx="42" cy="16" r="2.5" fill="#10b981" />
        <rect x="138" y="12" width="36" height="8" rx="2" fill="#1e293b" />
        <text x="144" y="18" fill="#38bdf8" fontSize="6" fontWeight="bold">
          RUN ▶
        </text>
        <text x="25" y="32" fill="#64748b" fontSize="7" fontFamily="monospace">
          1
        </text>
        <rect x="36" y="27" width="36" height="5" rx="1.5" fill="#c084fc" />
        <rect x="76" y="27" width="55" height="5" rx="1.5" fill="#60a5fa" />
        <text x="25" y="44" fill="#64748b" fontSize="7" fontFamily="monospace">
          2
        </text>
        <rect x="42" y="39" width="30" height="5" rx="1.5" fill="#f472b6" />
        <rect x="76" y="39" width="58" height="5" rx="1.5" fill="#4ade80" />
        <text x="25" y="56" fill="#64748b" fontSize="7" fontFamily="monospace">
          3
        </text>
        <rect x="36" y="51" width="24" height="5" rx="1.5" fill="#c084fc" />
      </svg>
    );
  }

  if (kind === 'whiteboard' || id.includes('sketch') || id.includes('draw')) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <rect
          x="18"
          y="7"
          width="164"
          height="62"
          rx="6"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="1"
        />
        <rect x="23" y="12" width="9" height="52" rx="2.5" fill="#1e293b" />
        <circle cx="27.5" cy="19" r="2" fill="#38bdf8" />
        <rect x="25.5" y="25" width="4" height="4" rx="0.5" fill="#94a3b8" />
        <circle cx="27.5" cy="35" r="2" fill="#94a3b8" />
        <line x1="25.5" y1="43" x2="29.5" y2="43" stroke="#94a3b8" strokeWidth="1" />
        <rect
          x="44"
          y="16"
          width="38"
          height="24"
          rx="3"
          fill="rgba(56, 189, 248, 0.15)"
          stroke="#38bdf8"
          strokeWidth="1.5"
        />
        <circle
          cx="124"
          cy="28"
          r="14"
          fill="rgba(244, 114, 182, 0.15)"
          stroke="#f472b6"
          strokeWidth="1.5"
        />
        <line x1="82" y1="28" x2="106" y2="28" stroke="#e2e8f0" strokeWidth="1.5" />
        <polygon points="106,25 112,28 106,31" fill="#e2e8f0" />
        <path
          d="M 44 54 Q 74 44 104 54 T 164 52"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'doc' || id.includes('doc')) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <rect
          x="25"
          y="7"
          width="150"
          height="62"
          rx="6"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="1"
        />
        <rect x="35" y="14" width="55" height="5" rx="1.5" fill="#e2e8f0" />
        <rect x="35" y="25" width="7" height="7" rx="1.5" fill="#10b981" />
        <path
          d="M 37 28.5 L 38.5 30 L 41 27"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="46" y="27" width="80" height="3.5" rx="1" fill="#94a3b8" />
        <rect x="35" y="38" width="7" height="7" rx="1.5" fill="#10b981" />
        <path
          d="M 37 41.5 L 38.5 43 L 41 40"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="46" y="40" width="65" height="3.5" rx="1" fill="#94a3b8" />
        <rect
          x="35"
          y="51"
          width="7"
          height="7"
          rx="1.5"
          stroke="#64748b"
          strokeWidth="1"
          fill="none"
        />
        <rect x="46" y="53" width="90" height="3.5" rx="1" fill="#64748b" />
      </svg>
    );
  }

  if (kind === 'section' || id.includes('section')) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <rect
          x="18"
          y="8"
          width="164"
          height="60"
          rx="7"
          fill="rgba(30, 41, 59, 0.4)"
          stroke="#6366f1"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <rect x="26" y="14" width="45" height="7" rx="1.5" fill="#6366f1" />
        <rect
          x="26"
          y="26"
          width="66"
          height="34"
          rx="4"
          fill="#1e293b"
          stroke="#334155"
          strokeWidth="1"
        />
        <rect x="32" y="32" width="28" height="4" rx="1" fill="#e2e8f0" />
        <rect x="32" y="40" width="48" height="3" rx="1" fill="#64748b" />
        <rect
          x="100"
          y="26"
          width="66"
          height="34"
          rx="4"
          fill="#1e293b"
          stroke="#334155"
          strokeWidth="1"
        />
        <rect x="106" y="32" width="28" height="4" rx="1" fill="#e2e8f0" />
        <rect x="106" y="40" width="48" height="3" rx="1" fill="#64748b" />
      </svg>
    );
  }

  if (kind === 'trace-table' || id.includes('trace')) {
    return (
      <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
        <rect
          x="20"
          y="8"
          width="160"
          height="60"
          rx="5"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="1"
        />
        <rect x="20" y="8" width="160" height="18" fill="#1e293b" />
        <line x1="20" y1="26" x2="180" y2="26" stroke="#334155" strokeWidth="1" />
        <line x1="20" y1="46" x2="180" y2="46" stroke="#334155" strokeWidth="1" />
        <line x1="65" y1="8" x2="65" y2="68" stroke="#334155" strokeWidth="1" />
        <line x1="120" y1="8" x2="120" y2="68" stroke="#334155" strokeWidth="1" />
        <text x="42" y="20" fill="#38bdf8" fontSize="8" fontWeight="bold" textAnchor="middle">
          i
        </text>
        <text x="92" y="20" fill="#38bdf8" fontSize="8" fontWeight="bold" textAnchor="middle">
          nums[i]
        </text>
        <text x="150" y="20" fill="#38bdf8" fontSize="8" fontWeight="bold" textAnchor="middle">
          target - x
        </text>
        <text x="42" y="39" fill="#e2e8f0" fontSize="8" textAnchor="middle">
          0
        </text>
        <text x="92" y="39" fill="#e2e8f0" fontSize="8" textAnchor="middle">
          2
        </text>
        <text x="150" y="39" fill="#4ade80" fontSize="8" fontWeight="bold" textAnchor="middle">
          7 (match!)
        </text>
        <text x="42" y="59" fill="#94a3b8" fontSize="8" textAnchor="middle">
          1
        </text>
        <text x="92" y="59" fill="#94a3b8" fontSize="8" textAnchor="middle">
          7
        </text>
        <text x="150" y="59" fill="#94a3b8" fontSize="8" textAnchor="middle">
          2
        </text>
      </svg>
    );
  }

  return (
    <svg width="200" height="76" viewBox="0 0 200 76" fill="none">
      <rect
        x="25"
        y="8"
        width="150"
        height="60"
        rx="8"
        fill="#1e293b"
        style={{ stroke: swatch }}
        strokeWidth="1.5"
      />
      <rect
        x="35"
        y="16"
        width="12"
        height="12"
        rx="3"
        style={{ fill: swatch }}
        fillOpacity="0.3"
      />
      <rect x="53" y="19" width="55" height="6" rx="1.5" fill="#e2e8f0" />
      <rect x="35" y="36" width="105" height="4" rx="1.5" fill="#94a3b8" />
      <rect x="35" y="45" width="80" height="4" rx="1.5" fill="#64748b" />
      <rect x="35" y="54" width="55" height="4" rx="1.5" fill="#475569" />
    </svg>
  );
}

export function IdeaCatalogPreviewCard({ item }: { item: IdeaCatalogItem }) {
  return (
    <div className="idea-palette__preview-card">
      <div className="idea-palette__preview-mockup">
        <IdeaCatalogPreviewSvg item={item} />
      </div>
      <div className="idea-palette__preview-text">
        <div className="idea-palette__preview-title">{item.label}</div>
        <div className="idea-palette__preview-desc">{item.description}</div>
      </div>
    </div>
  );
}
