import { useEffect, useRef } from 'react';

interface RainCanvasProps {
  density: number;
  speedMultiplier: number;
  tuningIntensity: number;
  getAudioEnergy: () => number;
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

interface CursorRipple {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
}

export function RainCanvas({
  density,
  speedMultiplier,
  tuningIntensity,
  getAudioEnergy,
}: RainCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetDensityRef = useRef(density);
  const targetSpeedRef = useRef(speedMultiplier);
  const targetTuningRef = useRef(tuningIntensity);
  const getAudioEnergyRef = useRef(getAudioEnergy);

  useEffect(() => {
    targetDensityRef.current = density;
    targetSpeedRef.current = speedMultiplier;
  }, [density, speedMultiplier]);

  useEffect(() => {
    targetTuningRef.current = tuningIntensity;
  }, [tuningIntensity]);

  useEffect(() => {
    getAudioEnergyRef.current = getAudioEnergy;
  }, [getAudioEnergy]);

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
    const maxDrops = 175;
    let drops: Drop[] = [];
    const ripples: CursorRipple[] = [];

    let currentDensity = targetDensityRef.current;
    let currentSpeed = targetSpeedRef.current;
    let currentTuning = targetTuningRef.current;
    let smoothEnergy = 0;

    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;
    let lastPointerX = -999;
    let lastPointerY = -999;
    let lastSpawnAt = 0;

    const buildDrops = () => {
      drops = Array.from({ length: maxDrops }, () => {
        const depth = 0.4 + Math.random() * 0.8;
        return {
          x: Math.random() * (width + 200) - 100,
          y: Math.random() * height,
          len: (14 + Math.random() * 30) * depth,
          speed: (5 + Math.random() * 6.5) * depth,
          opacity: (0.1 + Math.random() * 0.24) * depth,
          width: depth > 0.9 ? 1.25 : 0.8,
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
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;

      targetMouseX = (localX / width - 0.5) * 2;
      targetMouseY = (localY / Math.max(1, rect.height) - 0.5) * 2;

      const now = performance.now();
      const dx = localX - lastPointerX;
      const dy = localY - lastPointerY;
      const dist = Math.hypot(dx, dy);

      if (
        localX >= 0 &&
        localX <= width &&
        localY >= 0 &&
        localY <= height &&
        dist > 14 &&
        now - lastSpawnAt > 24 &&
        ripples.length < 34
      ) {
        lastSpawnAt = now;
        lastPointerX = localX;
        lastPointerY = localY;
        ripples.push({
          x: localX + (Math.random() - 0.5) * 14,
          y: localY + (Math.random() - 0.5) * 10,
          vx: Math.max(-2.2, Math.min(2.2, dx * 0.04)) - 0.5,
          vy: 1.8 + Math.random() * 2.2,
          radius: 1.5,
          life: 0,
          maxLife: 24 + Math.random() * 14,
        });
      }
    };

    let lastTime = performance.now();
    let isVisible = true;

    const frame = (now: number) => {
      if (document.hidden || motionQuery.matches || !isVisible) {
        rafId = null;
        return;
      }

      const dt = Math.min(34, now - lastTime) / 16.667;
      lastTime = now;

      const audioEnergy = getAudioEnergyRef.current();
      smoothEnergy += (audioEnergy - smoothEnergy) * 0.14;

      const lerpFactor = Math.min(1, 0.032 * dt);
      currentDensity += (targetDensityRef.current - currentDensity) * lerpFactor;
      currentSpeed += (targetSpeedRef.current - currentSpeed) * lerpFactor;
      currentTuning += (targetTuningRef.current - currentTuning) * Math.min(1, 0.08 * dt);

      smoothMouseX += (targetMouseX - smoothMouseX) * 0.06;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.06;

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      const effectiveDensity = Math.min(
        1,
        Math.max(0.18, currentDensity * currentTuning + smoothEnergy * 0.28)
      );
      const effectiveSpeed = currentSpeed * (0.65 + 0.35 * currentTuning + smoothEnergy * 0.32);
      const activeCount = Math.max(18, Math.floor(maxDrops * effectiveDensity));
      const baseSlope = -0.17 + smoothMouseX * 0.06;
      const energyAlphaBoost = 0.55 + 0.45 * currentTuning + smoothEnergy * 0.25;

      // Batch droplets into 2 depth passes instead of 175 per-drop stroke() allocations
      const nearIndices: number[] = [];
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgba(245, 240, 230, ${Math.min(0.32, 0.2 * energyAlphaBoost).toFixed(2)})`;
      ctx.beginPath();

      for (let i = 0; i < activeCount; i++) {
        const d = drops[i];
        const moveStep = d.speed * effectiveSpeed * dt;
        d.y += moveStep;
        d.x += moveStep * baseSlope;

        if (d.y - d.len > height) {
          d.y = -d.len - Math.random() * 35;
          d.x = Math.random() * (width + 200) - 80;
        }
        if (d.x < -120) d.x = width + 80;
        if (d.x > width + 120) d.x = -80;

        if (d.depth > 0.9) {
          nearIndices.push(i);
          continue;
        }

        const drawX = d.x + smoothMouseX * 18 * d.depth;
        const drawY = d.y + smoothMouseY * 10 * d.depth;
        ctx.moveTo(drawX, drawY);
        ctx.lineTo(drawX + d.len * baseSlope, drawY + d.len);
      }
      ctx.stroke();

      if (nearIndices.length > 0) {
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = `rgba(245, 240, 230, ${Math.min(0.45, 0.34 * energyAlphaBoost).toFixed(2)})`;
        ctx.beginPath();
        for (let k = 0; k < nearIndices.length; k++) {
          const d = drops[nearIndices[k]];
          const drawX = d.x + smoothMouseX * 18 * d.depth;
          const drawY = d.y + smoothMouseY * 10 * d.depth;
          ctx.moveTo(drawX, drawY);
          ctx.lineTo(drawX + d.len * baseSlope, drawY + d.len);
        }
        ctx.stroke();
      }

      // Cursor movement streaks & ripples over title and radio
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          ripples.splice(i, 1);
          continue;
        }
        const progress = r.life / r.maxLife;
        const alpha = (1 - progress) * 0.35;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.radius += 0.45 * dt;

        ctx.strokeStyle = `rgba(245, 240, 230, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + r.vx * 3.5, r.y + r.vy * 4.2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(238, 106, 44, ${(alpha * 0.65).toFixed(2)})`;
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    const start = () => {
      if (rafId !== null || document.hidden || motionQuery.matches || !isVisible) return;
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

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) start();
        else stop();
      },
      { threshold: 0.01 }
    );
    if (canvas.parentElement) io.observe(canvas.parentElement);

    resize();
    start();

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stop();
      io.disconnect();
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
      className="pointer-events-none absolute inset-0 h-full w-full z-25"
    />
  );
}
