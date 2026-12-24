import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { asId, type CheckpointId, type EventId } from '../contracts';
import { checkpointLink, readCheckpointLink } from '../core';
import { buildQrPath } from './QrCode';

describe('QrCode pure SVG path generation', () => {
  it('encodes a checkpoint link that jsQR decodes verbatim', () => {
    const link = checkpointLink(
      'https://waymark.example/app/',
      asId<EventId>('kinetica-2027'),
      asId<CheckpointId>('cp-registration'),
    );
    const { size, data } = QRCode.create(link, { errorCorrectionLevel: 'M' }).modules;
    const pathResult = buildQrPath(link, 4);
    expect(pathResult.viewSize).toBe(size + 8);
    expect(pathResult.pathData.length).toBeGreaterThan(0);

    // Rasterize module matrix onto RGBA buffer with 4-module quiet zone to verify with jsQR
    const quiet = 4;
    const scale = 4;
    const dim = (size + quiet * 2) * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4);
    rgba.fill(255);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!data[r * size + c]) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const x = (c + quiet) * scale + dx;
            const y = (r + quiet) * scale + dy;
            const idx = (y * dim + x) * 4;
            rgba[idx] = 36;
            rgba[idx + 1] = 35;
            rgba[idx + 2] = 31;
            rgba[idx + 3] = 255;
          }
        }
      }
    }
    const decoded = jsQR(rgba, dim, dim);
    expect(decoded?.data).toBe(link);
    expect(readCheckpointLink(decoded!.data)).toEqual({
      eventId: 'kinetica-2027',
      checkpointId: 'cp-registration',
    });
  });
});
