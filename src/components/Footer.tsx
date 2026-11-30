interface FooterProps {
  onNavigateListen?: () => void;
}

export function Footer({ onNavigateListen }: FooterProps) {
  return (
    <footer className="bg-[#F5F0E6] text-[#2236E8] px-5 sm:px-8 pt-16 pb-24 border-t border-[#2236E8]/15">
      <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-end sm:justify-between gap-8">
        <p className="font-display font-bold text-5xl sm:text-7xl md:text-8xl leading-[0.94] tracking-[-0.02em] text-[#2236E8] text-balance">
          Come and{' '}
          <span className="font-script font-normal text-[1.18em] text-[#EE6A2C]">
            listen.
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-4">
          {onNavigateListen && (
            <button
              type="button"
              onClick={onNavigateListen}
              className="inline-flex min-h-[44px] items-center gap-3 rounded-full bg-[#2236E8] px-6 py-2.5 font-serif text-lg text-[#FFFFFF] hover:bg-[#0E1A80] transition-colors cursor-pointer"
            >
              <span>Open the mixer</span>
              <span aria-hidden="true" className="text-[#EE6A2C]">
                →
              </span>
            </button>
          )}
          <p className="font-serif text-lg text-[#0E1A80]/75">
            Dhaka monsoon field recordings
          </p>
        </div>
      </div>
    </footer>
  );
}
