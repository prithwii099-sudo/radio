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

      const midY = height * 0.5;
      const meterWidth = 10;
      const waveRight = width - meterWidth - 14;

      // Baseline reference hairlines
      ctx.strokeStyle = 'rgba(34, 54, 232, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(waveRight, midY);
      ctx.stroke();

      // Real time-domain waveform from Web Audio AnalyserNode
      ctx.strokeStyle = playing ? '#2236E8' : 'rgba(34, 54, 232, 0.35)';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const samples = waveformBuf.length;
      const sliceX = waveRight / Math.max(1, samples - 1);

      for (let i = 0; i < samples; i++) {
        const sample = hasData ? (waveformBuf[i] - 128) / 128 : 0;
        // Amplify subtle rain waveform visually while remaining proportional to true PCM amplitude
        const amplitude = Math.max(-1, Math.min(1, sample * 2.4));
        const x = i * sliceX;
        const y = midY + amplitude * (height * 0.42);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Right-hand vertical RMS level meter
      const barX = width - meterWidth;
      ctx.fillStyle = 'rgba(34, 54, 232, 0.12)';
      ctx.fillRect(barX, 4, meterWidth, height - 8);

      const levelPx = Math.max(2, smoothEnergy * (height - 8));
      ctx.fillStyle = smoothEnergy > 0.72 ? '#EE6A2C' : '#2236E8';
      ctx.fillRect(barX, height - 4 - levelPx, meterWidth, levelPx);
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
