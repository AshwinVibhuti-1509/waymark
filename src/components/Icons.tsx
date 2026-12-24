/**
 * Otl Aicher–inspired 24×24 geometric pictograms and directional arrows.
 * Pure React SVG elements; no imported markup.
 */
import type { DestinationCategory, EdgeKind, HeadingDegrees, RelativeTurn } from '../contracts';

interface IconProps {
  readonly size?: number;
}

export function BrandMark({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" stroke="currentColor" strokeWidth="2.2" />
      <path d="M6 17L12 7L18 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
      <rect x="10.25" y="14.5" width="3.5" height="3.5" fill="#B83C29" />
    </svg>
  );
}

/**
 * Displays a visitor-relative turn arrow when `turn` is known; otherwise rotates by
 * diagram `heading` (0 = up, clockwise) with a hollow ring distinguishing map bearing
 * from a left/right instruction.
 */
export function DirectionArrow({
  turn,
  heading = null,
  size = 20,
}: {
  readonly turn: RelativeTurn | null;
  readonly heading?: HeadingDegrees | null;
  readonly size?: number;
}) {
  const rotateMap: Record<RelativeTurn, number> = {
    straight: 0,
    'slight-right': 45,
    right: 90,
    'sharp-right': 135,
    'u-turn': 180,
    'sharp-left': -135,
    left: -90,
    'slight-left': -45,
  };

  if (turn === null) {
    if (heading !== null) {
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          style={{ transform: `rotate(${heading}deg)` }}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
          <path d="M12 18V7M7.5 11.5L12 6.5L16.5 11.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
        </svg>
      );
    }
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2.4" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </svg>
    );
  }

  if (turn === 'u-turn') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M16 19V9a4 4 0 0 0-8 0v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
        <path d="M4.5 14L8 18.5L11.5 14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={{ transform: `rotate(${rotateMap[turn]}deg)` }}
      aria-hidden="true"
    >
      <path d="M12 20V5.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="square" />
      <path d="M6 11L12 5L18 11" stroke="currentColor" strokeWidth="2.8" strokeLinecap="square" />
    </svg>
  );
}

export function CategoryIcon({ category, size = 16 }: { readonly category: DestinationCategory; readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {category === 'registration' && (
        <>
          <rect x="4" y="5" width="16" height="14" stroke="currentColor" strokeWidth="2" />
          <path d="M8 10h8M8 14h5" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {category === 'stage' && (
        <>
          <path d="M3 18h18M5 18V8l7-3 7 3v10" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        </>
      )}
      {category === 'workspace' && (
        <>
          <rect x="3" y="6" width="18" height="9" stroke="currentColor" strokeWidth="2" />
          <path d="M6 15v4M18 15v4M8 10.5h8" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {category === 'workshop' && <path d="M4 19L15 8M13 4l7 7-3 3-7-7 3-3Z" stroke="currentColor" strokeWidth="2" />}
      {category === 'mentoring' && (
        <>
          <circle cx="8" cy="8" r="2.6" stroke="currentColor" strokeWidth="2" />
          <circle cx="16.5" cy="9" r="2.2" stroke="currentColor" strokeWidth="2" />
          <path d="M3.5 19c0-3 2-5 4.5-5s4.5 2 4.5 5M13.5 19c0-2.2 1.4-4 3.5-4s3.5 1.8 3.5 4" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {category === 'food' && (
        <path d="M7 4v7a2.5 2.5 0 0 0 2.5 2.5H10V20M7 4v6M10 4v6M16 4v16M16 4c2.4 0 3 2.5 3 5s-.6 4-3 4" stroke="currentColor" strokeWidth="2" />
      )}
      {category === 'help' && (
        <>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
          <path d="M9.5 9.2a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 2M12 16.8v.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
        </>
      )}
      {category === 'facilities' && (
        <>
          <circle cx="8" cy="6.5" r="2" fill="currentColor" />
          <path d="M8 10v9M16 10v9M12 4v16" stroke="currentColor" strokeWidth="2" />
          <circle cx="16" cy="6.5" r="2" fill="currentColor" />
        </>
      )}
      {category === 'exit' && (
        <path d="M13 4H5v16h8M11 12h9M16.5 8.5L20 12l-3.5 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      )}
      {category === 'other' && <rect x="6" y="6" width="12" height="12" stroke="currentColor" strokeWidth="2" />}
    </svg>
  );
}

export function StepFreeIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="5.5" r="2" fill="currentColor" />
      <path d="M10.5 9v6h6l2.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
      <path d="M9.5 11.5a5 5 0 1 0 5 6.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

export function TransitionIcon({ kind, size = 14 }: { readonly kind: EdgeKind; readonly size?: number }) {
  if (kind === 'lift') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" stroke="currentColor" strokeWidth="2" />
        <path d="M8.5 15V9M6 11.5L8.5 9 11 11.5M15.5 9v6M13 12.5L15.5 15 18 12.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      </svg>
    );
  }
  if (kind === 'stairs') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 18h4v-4h4v-4h4V6h4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
      </svg>
    );
  }
  if (kind === 'ramp') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 18L20 9v9H4Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12h16" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function ToolIcon({ name, size = 18 }: { readonly name: string; readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {name === 'select' && <path d="M6 4l12 8-5.5 1.2L15 19l-2.5 1-2.5-5.8L6 18V4Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" />}
      {name === 'node' && (
        <>
          <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {name === 'edge' && (
        <>
          <circle cx="6" cy="18" r="2.8" fill="currentColor" />
          <circle cx="18" cy="6" r="2.8" fill="currentColor" />
          <path d="M8 16L16 8" stroke="currentColor" strokeWidth="2.2" />
        </>
      )}
      {name === 'close' && (
        <>
          <path d="M4 12h16" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" />
          <path d="M8 8l8 8M16 8l-8 8" stroke="currentColor" strokeWidth="2.4" />
        </>
      )}
      {name === 'sign' && (
        <>
          <rect x="4" y="5" width="16" height="10" stroke="currentColor" strokeWidth="2" />
          <path d="M12 15v5M9 10h6M13 8l2 2-2 2" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {name === 'route' && (
        <>
          <circle cx="6" cy="17" r="2.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="18" cy="7" r="2.5" fill="currentColor" />
          <path d="M8.5 17H12V7h3.5" stroke="currentColor" strokeWidth="2.2" />
        </>
      )}
      {name === 'pan' && <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" stroke="currentColor" strokeWidth="1.9" />}
      {name === 'search' && (
        <>
          <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="2" />
          <path d="M15 15l5 5" stroke="currentColor" strokeWidth="2.4" />
        </>
      )}
      {name === 'print' && (
        <>
          <path d="M7 8V4h10v4M7 16H4V9h16v7h-3" stroke="currentColor" strokeWidth="2" />
          <rect x="7" y="13" width="10" height="7" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {name === 'diff' && (
        <>
          <rect x="3" y="5" width="8" height="14" stroke="currentColor" strokeWidth="2" />
          <rect x="13" y="5" width="8" height="14" stroke="currentColor" strokeWidth="2" fill="currentColor" fillOpacity="0.16" />
          <path d="M15.5 12h3M17 10.5v3" stroke="currentColor" strokeWidth="1.8" />
        </>
      )}
      {name === 'visitor' && (
        <>
          <circle cx="12" cy="7" r="2.8" stroke="currentColor" strokeWidth="2" />
          <path d="M6.5 20v-4a5.5 5.5 0 0 1 11 0v4" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {name === 'qr' && (
        <>
          <rect x="3" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" />
          <rect x="14" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" />
          <rect x="3" y="14" width="7" height="7" stroke="currentColor" strokeWidth="2" />
          <path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 20h3" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {name === 'export' && <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 16v4h16v-4" stroke="currentColor" strokeWidth="2" />}
      {name === 'import' && <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4 16v4h16v-4" stroke="currentColor" strokeWidth="2" />}
      {name === 'undo' && <path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10" stroke="currentColor" strokeWidth="2" />}
      {name === 'redo' && <path d="M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10" stroke="currentColor" strokeWidth="2" />}
      {name === 'close-x' && <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" />}
      {name === 'check' && <path d="M4.5 12.5L9.5 17.5L19.5 7" stroke="currentColor" strokeWidth="2.4" />}
      {name === 'warning' && (
        <>
          <path d="M12 4L3 20h18L12 4Z" stroke="currentColor" strokeWidth="2" />
          <path d="M12 10v4.5M12 17v.6" stroke="currentColor" strokeWidth="2.2" />
        </>
      )}
    </svg>
  );
}
