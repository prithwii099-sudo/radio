import { useEffect, useRef } from 'react';

interface LiveAnalyserCanvasProps {
  isPlaying: boolean;
  getTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean;
  getAudioEnergy: () => number;
}

export function LiveAnalyserCanvas({
  isPlaying,
  getTimeDomainData,
  getAudioEnergy,
}: LiveAnalyserCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const getTimeDomainRef = useRef(getTimeDomainData);
  const getEnergyRef = useRef(getAudioEnergy);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    getTimeDomainRef.current = getTimeDomainData;
  }, [getTimeDomainData]);

  useEffect(() => {
    getEnergyRef.current = getAudioEnergy;
  }, [getAudioEnergy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const waveformBuf = new Uint8Array(new ArrayBuffer(256));
    let rafId: number | null = null;
    let width = 0;
    let height = 0;
    let smoothEnergy = 0;
    let peakEnergy = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      if (width <= 0 || height <= 0) return;

      const playing = isPlayingRef.current;
      const hasData = playing && getTimeDomainRef.current(waveformBuf);
      const rawEnergy = playing ? getEnergyRef.current() : 0;
      smoothEnergy += (rawEnergy - smoothEnergy) * 0.22;
      peakEnergy = Math.max(smoothEnergy, peakEnergy * 0.985);
      if (!playing) peakEnergy = 0;

      const midY = height * 0.5;
      const meterWidth = 12;
      const waveRight = width - meterWidth - 18;

      // Oscilloscope baseline & subtle quarter calibration marks
      ctx.strokeStyle = 'rgba(34, 54, 232, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(waveRight, midY);
      for (let i = 1; i < 8; i++) {
        const tx = (waveRight / 8) * i;
        ctx.moveTo(tx, midY - 4);
        ctx.lineTo(tx, midY + 4);
      }
      ctx.stroke();

      // Real time-domain waveform from Web Audio AnalyserNode
      ctx.strokeStyle = playing ? '#2236E8' : 'rgba(34, 54, 232, 0.34)';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const samples = waveformBuf.length;
      const sliceX = waveRight / Math.max(1, samples - 1);

      for (let i = 0; i < samples; i++) {
        const sample = hasData ? (waveformBuf[i] - 128) / 128 : 0;
        const amplitude = Math.max(-1, Math.min(1, sample * 2.6));
        const x = i * sliceX;
        const y = midY + amplitude * (height * 0.42);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Right-hand segmented analogue VU level bar + peak-hold hairline
      const barX = width - meterWidth;
      const barTop = 4;
      const barHeight = Math.max(8, height - 8);
      const segments = 10;
      const gap = 2;
      const segHeight = (barHeight - gap * (segments - 1)) / segments;
      const activeSegments = Math.round(smoothEnergy * segments);

      for (let s = 0; s < segments; s++) {
        const segIdxFromBottom = segments - 1 - s;
        const sy = barTop + s * (segHeight + gap);
        const lit = playing && segIdxFromBottom < activeSegments;
        const isWarmZone = segIdxFromBottom >= 7;
        ctx.fillStyle = lit
          ? isWarmZone
            ? '#EE6A2C'
            : '#2236E8'
          : 'rgba(14, 26, 128, 0.12)';
        ctx.fillRect(barX, sy, meterWidth, Math.max(1, segHeight));
      }

      if (playing && peakEnergy > 0.04) {
        const peakY = barTop + barHeight * (1 - Math.min(1, peakEnergy));
        ctx.fillStyle = '#EE6A2C';
        ctx.fillRect(barX - 2, Math.max(barTop, peakY - 1), meterWidth + 4, 2);
      }
    };

    const loop = () => {
      if (document.hidden) {
        rafId = null;
        return;
      }
      draw();
      if (isPlayingRef.current && !motionQuery.matches) {
        rafId = window.requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    };

    resize();
    draw();

    if (isPlaying && !motionQuery.matches) {
      rafId = window.requestAnimationFrame(loop);
    }

    const ro = new ResizeObserver(() => {
      resize();
      draw();
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isPlaying]);

  return (
    <div className="w-full h-16 sm:h-20 relative">
      <canvas
        ref={canvasRef}
        data-testid="live-analyser-canvas"
        aria-label="Live audio waveform and signal level meter"
        className="block h-full w-full"
      />
    </div>
  );
}
