import {
  MIXER_LAYERS,
  getMoodById,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import type { PresetSelection } from '../audio/mixStorage';

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1350;

export interface PosterBarSpec {
  id: string;
  label: string;
  percent: number;
  fillRatio: number;
  accent: boolean;
}

export interface CoverRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Pure object-fit: cover crop calculator so offscreen poster photos keep clean aspect framing.
 */
export function computeCoverCrop(
  imgWidth: number,
  imgHeight: number,
  targetWidth: number,
  targetHeight: number,
  zoom = 1,
  anchorY = 0.5
): CoverRect {
  if (imgWidth <= 0 || imgHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return { sx: 0, sy: 0, sw: 1, sh: 1 };
  }

  const targetRatio = targetWidth / targetHeight;
  const imgRatio = imgWidth / imgHeight;

  let baseW = imgWidth;
  let baseH = imgHeight;
  if (imgRatio > targetRatio) {
    baseW = imgHeight * targetRatio;
  } else {
    baseH = imgWidth / targetRatio;
  }

  const safeZoom = Math.max(1, zoom);
  const sw = baseW / safeZoom;
  const sh = baseH / safeZoom;
  const sx = Math.max(0, (imgWidth - sw) * 0.5);
  const sy = Math.max(0, Math.min(imgHeight - sh, (imgHeight - sh) * anchorY));

  return { sx, sy, sw, sh };
}

export function buildPosterBars(levels: MixerLevels): PosterBarSpec[] {
  return MIXER_LAYERS.map((layer) => {
    const pct = Math.max(0, Math.min(100, Math.round(levels[layer.id] ?? 0)));
    return {
      id: layer.id,
      label: layer.name,
      percent: pct,
      fillRatio: pct / 100,
      accent: layer.id === 'rickshawBell',
    };
  });
}

export function buildPosterHeadline(
  activePhotoMood: MoodId,
  activePreset: PresetSelection
): { trackTitle: string; subtitle: string; badge: string } {
  const mood = getMoodById(activePhotoMood);
  if (activePreset === 'custom') {
    return {
      trackTitle: `${mood.trackName} (Custom)`,
      subtitle: 'Hand-balanced monsoon field recording mix',
      badge: 'Custom mix',
    };
  }
  return {
    trackTitle: mood.trackName,
    subtitle: mood.memoryLine,
    badge: `${mood.number} · ${mood.name}`,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function loadPosterImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface RenderPosterParams {
  activePhotoMood: MoodId;
  activePreset: PresetSelection;
  levels: MixerLevels;
  siteUrl: string;
}

export async function renderMixPosterCanvas(
  params: RenderPosterParams
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const mood = getMoodById(params.activePhotoMood);
  const { trackTitle, subtitle, badge } = buildPosterHeadline(
    params.activePhotoMood,
    params.activePreset
  );
  const bars = buildPosterBars(params.levels);

  // Base cobalt ground
  ctx.fillStyle = '#2236E8';
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  // Mood artwork with clean cover crop & museum cobalt grade
  const img = await loadPosterImage(mood.photoSrc);
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const zoom = mood.id === 'lonely' ? 1.46 : 1;
    const anchorY = mood.id === 'lonely' ? 0.92 : 0.5;
    const crop = computeCoverCrop(
      img.naturalWidth,
      img.naturalHeight,
      POSTER_WIDTH,
      POSTER_HEIGHT,
      zoom,
      anchorY
    );
    ctx.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      POSTER_WIDTH,
      POSTER_HEIGHT
    );

    // Light cobalt color grade + vertical gradient scrim keeping top typography crisp
    ctx.fillStyle = 'rgba(34, 54, 232, 0.52)';
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

    const scrim = ctx.createLinearGradient(0, 0, 0, POSTER_HEIGHT);
    scrim.addColorStop(0, 'rgba(14, 26, 128, 0.72)');
    scrim.addColorStop(0.42, 'rgba(34, 54, 232, 0.42)');
    scrim.addColorStop(1, 'rgba(14, 26, 128, 0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  }

  const padX = 72;

  // Top Header Row: "Rain Radio" + mood badge
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '700 44px "Bodoni Moda", Georgia, serif';
  ctx.fillText('Rain Radio', padX, 108);
  const wordmarkW = ctx.measureText('Rain Radio').width;

  ctx.fillStyle = '#EE6A2C';
  ctx.font = '400 54px "Pinyon Script", cursive';
  ctx.fillText('Monsoon', padX + wordmarkW + 18, 110);

  ctx.fillStyle = '#F5F0E6';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(badge, POSTER_WIDTH - padX, 104);
  ctx.textAlign = 'left';

  // Thin top rule
  ctx.strokeStyle = 'rgba(245, 240, 230, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, 138);
  ctx.lineTo(POSTER_WIDTH - padX, 138);
  ctx.stroke();

  // Track Name in large Bodoni Moda
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '700 84px "Bodoni Moda", Georgia, serif';
  const titleLines = wrapTextLines(ctx, trackTitle, POSTER_WIDTH - padX * 2, 3);
  let cursorY = 300;
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += 92;
  }

  // Subtle subtitle in Instrument Serif
  ctx.fillStyle = 'rgba(245, 240, 230, 0.9)';
  ctx.font = '400 32px "Instrument Serif", Georgia, serif';
  const subLines = wrapTextLines(ctx, subtitle, POSTER_WIDTH - padX * 2, 2);
  let subY = cursorY + 12;
  for (const sLine of subLines) {
    ctx.fillText(sLine, padX, subY);
    subY += 42;
  }

  // Cream Rounded Soundscape Bars Card
  const cardX = 64;
  const cardY = 668;
  const cardW = POSTER_WIDTH - cardX * 2;
  const cardH = 540;

  ctx.save();
  ctx.shadowColor = 'rgba(8, 14, 96, 0.42)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#F5F0E6';
  ctx.fill();
  ctx.restore();

  // Five Channel Bars inside Cream Card
  const innerX = cardX + 52;
  const innerRight = cardX + cardW - 52;
  const barStartX = cardX + 350;
  const barMaxW = innerRight - barStartX - 88;
  const firstRowY = cardY + 86;
  const rowGap = 92;

  bars.forEach((bar, index) => {
    const rowY = firstRowY + index * rowGap;

    if (index > 0) {
      ctx.strokeStyle = 'rgba(34, 54, 232, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, rowY - 46);
      ctx.lineTo(innerRight, rowY - 46);
      ctx.stroke();
    }

    // Layer label (Instrument Serif)
    ctx.fillStyle = '#0E1A80';
    ctx.font = '400 34px "Instrument Serif", Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(bar.label, innerX, rowY);

    // Track trough
    const barH = 12;
    const barY = rowY - barH / 2;
    drawRoundedRect(ctx, barStartX, barY, barMaxW, barH, 6);
    ctx.fillStyle = 'rgba(34, 54, 232, 0.16)';
    ctx.fill();

    // Active level fill
    const fillW = Math.max(bar.fillRatio > 0 ? 12 : 0, Math.round(barMaxW * bar.fillRatio));
    if (fillW > 0) {
      drawRoundedRect(ctx, barStartX, barY, fillW, barH, 6);
      ctx.fillStyle = bar.accent ? '#EE6A2C' : '#2236E8';
      ctx.fill();
    }

    // Tabular percentage
    ctx.fillStyle = '#0E1A80';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${bar.percent}%`, innerRight, rowY + 1);
    ctx.textAlign = 'left';
  });

  // Bottom Site URL Footer Strip
  const footerY = 1278;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '400 28px "Instrument Serif", Georgia, serif';
  ctx.fillText('Dhaka monsoon field recordings', padX, footerY);

  ctx.textAlign = 'right';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F5F0E6';
  ctx.fillText(params.siteUrl, POSTER_WIDTH - padX, footerY);
  ctx.textAlign = 'left';

  return canvas;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode poster PNG'));
    }, 'image/png');
  });
}

export async function exportMixPoster(
  params: RenderPosterParams
): Promise<'shared' | 'downloaded'> {
  const canvas = await renderMixPosterCanvas(params);
  const blob = await canvasToPngBlob(canvas);
  const filename = `rain-radio-${params.activePreset}.png`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          title: 'Rain Radio mix',
          text: 'My Dhaka monsoon soundscape mix on Rain Radio',
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall back to direct PNG download if share fails
    }
  }

  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
  return 'downloaded';
}
