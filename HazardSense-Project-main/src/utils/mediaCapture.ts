import { DetectionBox, SafetyZone } from '../types';

interface RenderOptions {
  mediaEl: HTMLVideoElement | HTMLImageElement | null;
  zones: SafetyZone[];
  detections: DetectionBox[];
  showOverlays: boolean;
  timestamp: string;
}

export function drawFrameToCanvas(
  canvas: HTMLCanvasElement,
  { mediaEl, zones, detections, showOverlays, timestamp }: RenderOptions
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, w, h);

  if (mediaEl) {
    try {
      ctx.drawImage(mediaEl, 0, 0, w, h);
    } catch {
      // ignore tainted or unready media frames
    }
  }

  if (showOverlays) {
    zones
      .filter((z) => z.active)
      .forEach((zone) => {
        if (zone.points.length < 3) return;
        ctx.save();
        ctx.beginPath();
        zone.points.forEach((pt, i) => {
          const px = (pt.x / 1000) * w;
          const py = (pt.y / 562) * h;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
        ctx.fill();
        ctx.strokeStyle = zone.color;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.stroke();
        ctx.restore();
      });

    detections.forEach((box) => {
      const x = ((box.leftPct ?? box.startPct) / 100) * w;
      const y = (box.topPct / 100) * h;
      const bw = (box.widthPct / 100) * w;
      const bh = (box.heightPct / 100) * h;
      const color = box.status === 'compliant' ? '#15803D' : '#DC2626';

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, bw, bh);

      const labelText = `${box.label} ${box.confidence}%`;
      ctx.font = '600 14px monospace';
      const textWidth = ctx.measureText(labelText).width + 14;
      ctx.fillStyle = color;
      // Label under the box (as on screen) so it never covers the worker's face.
      const labelY = Math.min(h - 22, y + bh);
      ctx.fillRect(x, labelY, textWidth, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, x + 7, labelY + 16);
      ctx.restore();
    });
  }

  // Timestamp stamp
  ctx.save();
  ctx.fillStyle = 'rgba(17, 24, 39, 0.85)';
  ctx.fillRect(16, h - 42, 195, 26);
  ctx.fillStyle = '#F9FAFB';
  ctx.font = '500 13px monospace';
  ctx.fillText(timestamp, 24, h - 24);
  ctx.restore();
}

export function captureCanvasDataUrl(
  options: RenderOptions,
  size: { width: number; height: number; quality: number } = { width: 1280, height: 720, quality: 0.9 }
): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    drawFrameToCanvas(canvas, options);
    return canvas.toDataURL('image/jpeg', size.quality);
  } catch {
    return null;
  }
}
