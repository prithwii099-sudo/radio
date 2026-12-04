import { useEffect, useRef, useState } from 'react';
import { MOODS, getMoodById, type MoodId } from '../data/moods';
import { PoemVerseBlock } from './PoemVerseBlock';

interface MoodsSectionProps {
  activeMood: MoodId;
  onSelectMood: (moodId: MoodId) => void;
}

interface GlassDroplet {
  x: number;
  y: number;
  r: number;
  vy: number;
  trail: number;
  wobble: number;
}

function RainOnGlassOverlay({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let width = 0;
    let height = 0;
    let isVisible = true;

    const droplets: GlassDroplet[] = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.2,
      vy: 0.002 + Math.random() * 0.0045,
      trail: 10 + Math.random() * 20,
      wobble: Math.random() * Math.PI * 2,
    }));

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

    const tick = (now: number) => {
      if (document.hidden || !isVisible) {
        rafId = null;
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (const d of droplets) {
        d.y += d.vy;
        if (d.y > 1.06) {
          d.y = -0.06;
          d.x = Math.random();
        }
        const px = d.x * width + Math.sin(now * 0.003 + d.wobble) * 1.4;
        const py = d.y * height;

        // Subtle moisture streak behind droplet
        const grad = ctx.createLinearGradient(px, py - d.trail, px, py);
        grad.addColorStop(0, 'rgba(245, 240, 230, 0)');
        grad.addColorStop(1, 'rgba(245, 240, 230, 0.28)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1, d.r * 0.65);
        ctx.beginPath();
        ctx.moveTo(px, py - d.trail);
        ctx.lineTo(px, py);
        ctx.stroke();

        // Rain-on-glass water bead highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.arc(px, py, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId === null && !document.hidden && isVisible) {
        rafId = window.requestAnimationFrame(tick);
      }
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

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((e) => e.isIntersecting);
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
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full z-10"
    />
  );
}

export function MoodsSection({ activeMood, onSelectMood }: MoodsSectionProps) {
  const [hoveredMood, setHoveredMood] = useState<MoodId | null>(null);
  const selectedPreset = getMoodById(activeMood);

  return (
    <section
      id="moods"
      className="bg-[#F5F0E6] text-[#2236E8] py-14 sm:py-20 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-6xl">
        {/* Heading + Live crossfading track bar */}
        <div className="reveal-block flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-8 border-b border-[#2236E8]/20">
          <div>
            <h2 className="font-display font-bold text-4xl sm:text-5xl md:text-6xl leading-[1.04] text-[#2236E8] text-balance">
              Three moods,{' '}
              <span className="font-script font-normal text-[1.24em] text-[#EE6A2C]">
                one monsoon.
              </span>
            </h2>
            <p className="mt-3 max-w-[60ch] font-serif text-xl sm:text-2xl leading-[1.45] text-[#0E1A80]/85">
              Choose a mood below to crossfade the rain layers and filter curve in real time.
            </p>
          </div>

          {/* Active track indicator (updates in large serif as mood crossfades) */}
          <div className="md:text-right shrink-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8430F]">
              {selectedPreset.dhakaPlace} · {selectedPreset.frequencyKc}
            </p>
            <p
              data-testid="active-mood-track"
              className="mt-1 font-serif text-2xl sm:text-3xl text-[#2236E8] transition-opacity duration-500 motion-reduce:transition-none"
            >
              {selectedPreset.trackName}
            </p>
          </div>
        </div>

        {/* Three organized gallery plates: uncropped landscape artwork + crisp caption block below */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {MOODS.map((mood) => {
            const isSelected = mood.id === activeMood;
            const showGlassRain = hoveredMood === mood.id || isSelected;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => onSelectMood(mood.id)}
                onPointerEnter={() => setHoveredMood(mood.id)}
                onPointerLeave={() =>
                  setHoveredMood((prev) => (prev === mood.id ? null : prev))
                }
                onFocus={() => setHoveredMood(mood.id)}
                onBlur={() => setHoveredMood((prev) => (prev === mood.id ? null : prev))}
                aria-pressed={isSelected}
                aria-label={`Select ${mood.name} mood — ${mood.trackName}`}
                className={`reveal-card group flex h-full w-full flex-col overflow-hidden rounded-[24px] bg-[#FFFFFF] text-left text-[#0E1A80] transition-all duration-300 motion-reduce:transition-none cursor-pointer ${
                  isSelected
                    ? 'ring-[2.5px] ring-[#EE6A2C] shadow-[0_18px_42px_rgba(34,54,232,0.14)]'
                    : 'ring-1 ring-[#2236E8]/15 hover:ring-[#2236E8]/40'
                }`}
              >
                {/* Landscape artwork frame (zero text obstructing the painting) */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E1A80]">
                  <img
                    src={mood.photoSrc}
                    srcSet={mood.photoSrcSet || undefined}
                    sizes="(max-width: 767px) 92vw, 380px"
                    loading="lazy"
                    decoding="async"
                    alt={mood.photoAlt}
                    referrerPolicy="no-referrer"
                    style={{ objectPosition: mood.photoPosition }}
                    className="h-full w-full object-cover saturate-[0.98] contrast-[1.02] transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                  {/* Subtle cobalt glaze */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#2236E8]/[0.06] pointer-events-none"
                  />
                  {/* Rain-on-glass droplets sliding down on hover, focus, or active selection */}
                  <RainOnGlassOverlay active={showGlassRain} />
                </div>

                {/* Clean structured caption tray */}
                <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6 md:p-5 lg:p-6 border-t border-[#2236E8]/12">
                  <div>
                    <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] md:text-[9.5px] lg:text-[11px] uppercase tracking-[0.12em] md:tracking-[0.06em] lg:tracking-[0.14em]">
                      <span className="text-[#0E1A80]/78 tabular-nums whitespace-nowrap">
                        {mood.number} · {mood.dhakaPlace}
                      </span>
                      <span
                        className={`tabular-nums whitespace-nowrap shrink-0 ${
                          isSelected ? 'text-[#B8430F] font-semibold' : 'text-[#0E1A80]/75'
                        }`}
                      >
                        {mood.frequencyKc}
                      </span>
                    </div>

                    <h3 className="mt-3 font-serif text-3xl sm:text-[2.1rem] leading-tight text-[#2236E8]">
                      {mood.name}
                    </h3>
                    <p className="mt-1.5 font-serif text-lg leading-snug text-[#0E1A80]/85">
                      {mood.memoryLine}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Crossfading full Tagore verse, own-words English meaning, and Bangla Wikisource link */}
        <PoemVerseBlock activeMood={activeMood} variant="landing" />
      </div>
    </section>
  );
}
