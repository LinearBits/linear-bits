import type { ConceptGlyph } from '@linearbits/typealong/typeAlongConcepts';

/** Tiny inline diagram per concept glyph — brand-neutral, `currentColor` strokes. */
export function ConceptGlyphIcon({
  glyph: g,
  className,
}: {
  glyph: ConceptGlyph;
  className?: string;
}) {
  const p = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (g) {
    case 'graph':
    case 'tree':
      return (
        <svg {...p}>
          <circle cx="12" cy="5" r="2.2" />
          <circle cx="5" cy="18" r="2.2" />
          <circle cx="19" cy="18" r="2.2" />
          <path d="M10.4 6.6 6.4 16M13.6 6.6l4 9.4M7 18h10" />
        </svg>
      );
    case 'queue':
      return (
        <svg {...p}>
          <rect x="3" y="8" width="5" height="8" rx="1" />
          <rect x="9.5" y="8" width="5" height="8" rx="1" />
          <rect x="16" y="8" width="5" height="8" rx="1" />
          <path d="M1.5 12H3M21 12h1.5" />
        </svg>
      );
    case 'stack':
      return (
        <svg {...p}>
          <rect x="6" y="4" width="12" height="4.5" rx="1" />
          <rect x="6" y="9.75" width="12" height="4.5" rx="1" />
          <rect x="6" y="15.5" width="12" height="4.5" rx="1" />
        </svg>
      );
    case 'array':
      return (
        <svg {...p}>
          <rect x="2.5" y="9" width="19" height="6" rx="1" />
          <path d="M8 9v6M14 9v6" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M9.3 4v16M14.6 4v16M4 9.3h16M4 14.6h16" />
        </svg>
      );
    case 'hashmap':
      return (
        <svg {...p}>
          <circle cx="6" cy="8" r="2" />
          <path d="M8 8h4l2 3h6" />
          <rect x="16" y="14" width="5" height="5" rx="1" />
          <path d="M12 8v6" />
        </svg>
      );
    case 'twoptr':
      return (
        <svg {...p}>
          <path d="M3 12h18" />
          <path d="M7 8l-3 4 3 4M17 8l3 4-3 4" />
        </svg>
      );
    case 'window':
      return (
        <svg {...p}>
          <rect x="2.5" y="9" width="19" height="6" rx="1" />
          <path d="M8.5 6v12M15.5 6v12" strokeWidth={2.2} />
        </svg>
      );
    case 'binary':
      return (
        <svg {...p}>
          <path d="M3 12h18" />
          <path d="M3 9v6M21 9v6" />
          <path d="M12 8v8" strokeWidth={2.2} />
        </svg>
      );
    case 'dp':
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M9.3 4v16M14.6 4v16M4 9.3h16M4 14.6h16" />
          <rect
            x="4.6"
            y="4.6"
            width="4.4"
            height="4.4"
            fill="currentColor"
            stroke="none"
            opacity="0.35"
          />
        </svg>
      );
    case 'heap':
      return (
        <svg {...p}>
          <path d="M12 3 3 20h18L12 3Z" />
          <path d="M12 3v17M7.5 11.5h9" />
        </svg>
      );
    case 'linkedlist':
      return (
        <svg {...p}>
          <rect x="2" y="9.5" width="6" height="5" rx="1" />
          <rect x="16" y="9.5" width="6" height="5" rx="1" />
          <path d="M8 12h5l3 0M14 10l2 2-2 2" />
        </svg>
      );
    case 'recursion':
      return (
        <svg {...p}>
          <path d="M8 6h6a4 4 0 0 1 0 8H6" />
          <path d="M8.5 3.5 5.5 6l3 2.5" />
          <circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'sort':
      return (
        <svg {...p}>
          <path d="M5 20V14M12 20V9M19 20V4" strokeWidth={2.2} />
        </svg>
      );
    case 'math':
      return (
        <svg {...p}>
          <path d="M5 4h14L11 12l8 8H5" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5 15 9M9 15l-2.5 2.5" />
        </svg>
      );
  }
}
