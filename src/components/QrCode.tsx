/**
 * Renders a scannable QR code as a single pure SVG <path> from `qrcode` modules.
 * Safe by design: no dangerouslySetInnerHTML, innerHTML, or injected markup.
 */
import { useMemo } from 'react';
import QRCode from 'qrcode';

export interface QrPathResult {
  readonly viewSize: number;
  readonly pathData: string;
}

export function buildQrPath(value: string, quietZone = 4): QrPathResult {
  const { size, data } = QRCode.create(value, { errorCorrectionLevel: 'M' }).modules;
  const segments: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (data[row * size + col]) {
        const x = col + quietZone;
        const y = row + quietZone;
        segments.push(`M${x},${y}h1v1h-1z`);
      }
    }
  }
  return { viewSize: size + quietZone * 2, pathData: segments.join('') };
}

interface QrCodeProps {
  readonly value: string;
  readonly size?: number;
  readonly label?: string;
}

export function QrCode({ value, size = 128, label }: QrCodeProps) {
  const encoded = useMemo(() => {
    try {
      return { ok: true as const, value: buildQrPath(value, 4) };
    } catch {
      return { ok: false as const };
    }
  }, [value]);

  if (!encoded.ok) {
    return (
      <div
        role="img"
        aria-label="QR encoding error"
        style={{
          width: size,
          height: size,
          border: '1px solid var(--signal)',
          color: 'var(--signal)',
          fontSize: 10,
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
          padding: 4,
        }}
      >
        QR encode error
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${encoded.value.viewSize} ${encoded.value.viewSize}`}
      role="img"
      aria-label={label ?? `QR code for ${value}`}
      shapeRendering="crispEdges"
      style={{ background: '#FFFFFF', border: '1px solid #24231F', display: 'block', flexShrink: 0 }}
    >
      <rect width={encoded.value.viewSize} height={encoded.value.viewSize} fill="#FFFFFF" />
      <path d={encoded.value.pathData} fill="#24231F" />
    </svg>
  );
}
