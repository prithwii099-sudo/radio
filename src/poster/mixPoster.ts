import {
  MIXER_LAYERS,
  getMoodById,
  type ChannelSources,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import { getSoundById } from '../data/soundLibrary';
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

export function buildPosterBars(
  levels: MixerLevels,
  sources?: ChannelSources
): PosterBarSpec[] {
  return MIXER_LAYERS.map((layer) => {
    const pct = Math.max(0, Math.min(100, Math.round(levels[layer.id] ?? 0)));
    const label = sources ? getSoundById(sources[layer.id]).shortTitle : layer.name;
    return {
      id: layer.id,
      label,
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
  sources?: ChannelSources;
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
  const bars = buildPosterBars(params.levels, params.sources);

  // Base cobalt ground
  ctx.fillStyle = '#2236E8';
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  // Mood artwork with clean cover crop & atmospheric cobalt grade
  const img = await loadPosterImage(mood.photoSrc);
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const crop = computeCoverCrop(
      img.naturalWidth,
      img.naturalHeight,
      POSTER_WIDTH,
      POSTER_HEIGHT,
      1,
      0.5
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

    // Cobalt darkroom wash + multi-stop gradient scrim for AA editorial contrast
    ctx.fillStyle = 'rgba(34, 54, 232, 0.44)';
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

    const scrim = ctx.createLinearGradient(0, 0, 0, POSTER_HEIGHT);
    scrim.addColorStop(0, 'rgba(14, 26, 128, 0.78)');
    scrim.addColorStop(0.38, 'rgba(14, 26, 128, 0.46)');
    scrim.addColorStop(0.75, 'rgba(14, 26, 128, 0.86)');
    scrim.addColorStop(1, 'rgba(14, 26, 128, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  }

  // Archival inset print border
  ctx.strokeStyle = 'rgba(245, 240, 230, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, POSTER_WIDTH - 72, POSTER_HEIGHT - 72);

  const padX = 76;

  // Top Header Row: "Rain Radio Monsoon বর্ষা" + catalog pressing stamp
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '700 42px "Bodoni Moda", Georgia, serif';
  ctx.fillText('Rain Radio', padX, 108);
  const wordmarkW = ctx.measureText('Rain Radio').width;

  ctx.fillStyle = '#EE6A2C';
  ctx.font = '400 52px "Pinyon Script", cursive';
  ctx.fillText('Monsoon', padX + wordmarkW + 16, 110);

  ctx.fillStyle = '#F5F0E6';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  const catalogLabel =
    params.activePreset === 'custom'
      ? `CUSTOM PRESSING · ${mood.frequencyKc}`
      : `${badge} · ${mood.frequencyKc}`;
  ctx.fillText(catalogLabel, POSTER_WIDTH - padX, 104);
  ctx.textAlign = 'left';

  // Thin top rule
  ctx.strokeStyle = 'rgba(245, 240, 230, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 134);
  ctx.lineTo(POSTER_WIDTH - padX, 134);
  ctx.stroke();

  // Neighborhood & Bengali Tagore line above main release headline
  ctx.fillStyle = 'rgba(245, 240, 230, 0.84)';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(`${mood.dhakaPlace.toUpperCase()} — ${mood.timeOfDay.toUpperCase()}`, padX, 184);

  // Track Name in bold Bodoni Moda (prevent 1-word orphans on longer release titles)
  ctx.fillStyle = '#FFFFFF';
  const titleFontSize = trackTitle.length > 21 ? 70 : 80;
  ctx.font = `700 ${titleFontSize}px "Bodoni Moda", Georgia, serif`;
  const titleLines = wrapTextLines(ctx, trackTitle, POSTER_WIDTH - padX * 2, 3);
  let cursorY = 278;
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += Math.round(titleFontSize * 1.12);
  }

  // Poetic subtitle in Instrument Serif
  ctx.fillStyle = 'rgba(245, 240, 230, 0.92)';
  ctx.font = '400 32px "Instrument Serif", Georgia, serif';
  const subLines = wrapTextLines(ctx, subtitle, POSTER_WIDTH - padX * 2, 2);
  let subY = cursorY + 6;
  for (const sLine of subLines) {
    ctx.fillText(sLine, padX, subY);
    subY += 42;
  }

  // Opening Bengali Tagore line in Noto Serif Bengali
  if (mood.poem.lines[0]) {
    ctx.fillStyle = '#F5F0E6';
    ctx.font = '500 28px "Noto Serif Bengali", Georgia, serif';
    ctx.fillText(mood.poem.lines[0], padX, Math.min(614, subY + 34));
  }

  // Cream Rounded Mixing Desk Sleeve Card
  const cardX = 64;
  const cardY = 668;
  const cardW = POSTER_WIDTH - cardX * 2;
  const cardH = 540;

  ctx.save();
  ctx.shadowColor = 'rgba(8, 14, 96, 0.44)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#F5F0E6';
  ctx.fill();
  ctx.restore();

  // Five Numbered Channel Bars inside Cream Card
  const innerX = cardX + 52;
  const innerRight = cardX + cardW - 52;
  const labelStartX = innerX + 50;
  const barStartX = cardX + 382;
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

    // Channel number (01..05)
    ctx.fillStyle = bar.accent ? '#EE6A2C' : 'rgba(34, 54, 232, 0.55)';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(index + 1).padStart(2, '0'), innerX, rowY + 1);

    // Layer label (Instrument Serif)
    ctx.fillStyle = '#0E1A80';
    ctx.font = '400 32px "Instrument Serif", Georgia, serif';
    ctx.fillText(bar.label, labelStartX, rowY, barStartX - labelStartX - 20);

    // Track trough
    const barH = 10;
    const barY = rowY - barH / 2;
    drawRoundedRect(ctx, barStartX, barY, barMaxW, barH, 5);
    ctx.fillStyle = 'rgba(14, 26, 128, 0.14)';
    ctx.fill();

    // Active level fill
    const fillW = Math.max(bar.fillRatio > 0 ? 12 : 0, Math.round(barMaxW * bar.fillRatio));
    if (fillW > 0) {
      drawRoundedRect(ctx, barStartX, barY, fillW, barH, 5);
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

  // Bottom Release Colophon Strip
  const footerY = 1276;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '400 26px "Instrument Serif", Georgia, serif';
  ctx.fillText('Dhaka monsoon archive — field recordings', padX, footerY);

  ctx.textAlign = 'right';
  ctx.font = '500 20px "JetBrains Mono", monospace';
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
