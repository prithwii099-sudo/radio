import { useEffect, useRef } from 'react';

interface RainCanvasProps {
  density: number;
  speedMultiplier: number;
}

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  opacity: number;
  width: number;
  depth: number;
}

export function RainCanvas({ density, speedMultiplier }: RainCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetDensityRef = useRef(density);
  const targetSpeedRef = useRef(speedMultiplier);

  useEffect(() => {
    targetDensityRef.current = density;
    targetSpeedRef.current = speedMultiplier;
  }, [density, speedMultiplier]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let width = 0;
    let height = 0;
    const maxDrops = 160;
    let drops: Drop[] = [];

    let currentDensity = targetDensityRef.current;
    let currentSpeed = targetSpeedRef.current;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    const buildDrops = () => {
      drops = Array.from({ length: maxDrops }, () => {
        const depth = 0.4 + Math.random() * 0.8;
        return {
          x: Math.random() * (width + 200) - 100,
          y: Math.random() * height,
          len: (14 + Math.random() * 30) * depth,
          speed: (5 + Math.random() * 6.5) * depth,
          opacity: (0.08 + Math.random() * 0.24) * depth,
          width: depth > 0.9 ? 1.2 : 0.75,
          depth,
        };
      });
    };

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
      if (drops.length === 0) buildDrops();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (width <= 0 || height <= 0) return;
      targetMouseX = (e.clientX / width - 0.5) * 2;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    let lastTime = performance.now();

    const frame = (now: number) => {
      if (document.hidden || motionQuery.matches) {
        rafId = null;
        return;
      }

      const dt = Math.min(34, now - lastTime) / 16.667;
      lastTime = now;

      // Smooth 1.5s-feel interpolation for rain intensity & speed on mood crossfade
      const lerpFactor = Math.min(1, 0.028 * dt);
      currentDensity += (targetDensityRef.current - currentDensity) * lerpFactor;
      currentSpeed += (targetSpeedRef.current - currentSpeed) * lerpFactor;

      smoothMouseX += (targetMouseX - smoothMouseX) * 0.06;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.06;

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      const activeCount = Math.max(24, Math.floor(maxDrops * Math.min(1, Math.max(0.2, currentDensity))));
      const baseSlope = -0.17 + smoothMouseX * 0.06;

      for (let i = 0; i < activeCount; i++) {
        const d = drops[i];
        const moveStep = d.speed * currentSpeed * dt;
        d.y += moveStep;
        d.x += moveStep * baseSlope;

        if (d.y - d.len > height) {
          d.y = -d.len - Math.random() * 35;
          d.x = Math.random() * (width + 200) - 80;
        }
        if (d.x < -120) d.x = width + 80;
        if (d.x > width + 120) d.x = -80;

        const parallaxX = smoothMouseX * 18 * d.depth;
        const parallaxY = smoothMouseY * 10 * d.depth;

        const drawX = d.x + parallaxX;
        const drawY = d.y + parallaxY;

        ctx.strokeStyle = `rgba(245, 240, 230, ${d.opacity})`;
        ctx.lineWidth = d.width;
        ctx.beginPath();
        ctx.moveTo(drawX, drawY);
        ctx.lineTo(drawX + d.len * baseSlope, drawY + d.len);
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    const start = () => {
      if (rafId !== null || document.hidden || motionQuery.matches) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    const stop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const handleMotionChange = () => {
      if (motionQuery.matches) {
        stop();
        ctx.clearRect(0, 0, width, height);
      } else {
        start();
      }
    };

    resize();
    start();

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stop();
      ro.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="hero-rain-canvas"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full z-10"
    />
  );
}
