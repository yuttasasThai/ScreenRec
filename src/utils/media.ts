import type { FitMode } from '../types/studio';

export interface MimeSelection {
  mimeType: string;
  extension: string;
}

export function getBestSupportedMimeType(): MimeSelection {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }

  const candidates: MimeSelection[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=h264,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks
    }
  }

  return { mimeType: '', extension: 'webm' };
}

export function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildRecordingFilename(extension: string, date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `views-rec-${yyyy}${mm}${dd}-${hh}${mi}${ss}.${extension}`;
}

/**
 * Draws an HTMLVideoElement into a target rectangle matching CSS object-fit: cover/contain
 * and optional horizontal mirroring.
 */
export function drawVideoWithFit(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: FitMode,
  mirror: boolean,
  emptyLabel: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base frame background
  ctx.fillStyle = '#111115';
  ctx.fillRect(x, y, w, h);

  if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const videoRatio = vw / vh;
    const targetRatio = w / h;

    let drawW = w;
    let drawH = h;
    let drawX = x;
    let drawY = y;

    if (fit === 'cover') {
      if (videoRatio > targetRatio) {
        drawH = h;
        drawW = h * videoRatio;
        drawX = x + (w - drawW) / 2;
      } else {
        drawW = w;
        drawH = w / videoRatio;
        drawY = y + (h - drawH) / 2;
      }
    } else {
      if (videoRatio > targetRatio) {
        drawW = w;
        drawH = w / videoRatio;
        drawY = y + (h - drawH) / 2;
      } else {
        drawH = h;
        drawW = h * videoRatio;
        drawX = x + (w - drawW) / 2;
      }
    }

    if (mirror) {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      const localX = drawX - x;
      const localY = drawY - y;
      ctx.drawImage(video, localX, localY, drawW, drawH);
    } else {
      ctx.drawImage(video, drawX, drawY, drawW, drawH);
    }
  } else {
    // Subtle neutral empty slot representation if recording starts before one side is loaded
    ctx.fillStyle = '#16161c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#6f6f7b';
    ctx.font = '500 18px "DM Sans", "Noto Sans Thai", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emptyLabel, x + w / 2, y + h / 2);
  }

  ctx.restore();
}

export function drawFloatingVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: FitMode,
  mirror: boolean,
  emptyLabel: string,
  radius = 16
): void {
  const r = Math.min(radius, w / 2, h / 2);

  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  ctx.clip();

  drawVideoWithFit(ctx, video, x, y, w, h, fit, mirror, emptyLabel);
  ctx.restore();

  // Crisp subtle studio border matching the preview window
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
