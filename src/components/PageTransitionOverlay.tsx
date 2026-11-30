interface PageTransitionOverlayProps {
  phase: 'idle' | 'entering' | 'exiting';
}

/**
 * Full-screen 0.6s cobalt wipe curtain (#2236E8) for route transitions between / and /listen.
 * Phase timing: 300ms entering (sweep in) + 300ms exiting (sweep out) = 600ms total.
 */
export function PageTransitionOverlay({ phase }: PageTransitionOverlayProps) {
  if (phase === 'idle') return null;

  return (
    <div
      aria-hidden="true"
      data-testid="cobalt-wipe"
      className={`fixed inset-0 z-50 bg-[#2236E8] pointer-events-none ${
        phase === 'entering' ? 'animate-cobalt-wipe-in' : 'animate-cobalt-wipe-out'
      }`}
    />
  );
}
