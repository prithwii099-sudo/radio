interface FooterProps {
  hasNowPlayingBar?: boolean;
  onNavigateListen?: () => void;
  onNavigateHome?: () => void;
}

export function Footer({
  hasNowPlayingBar = false,
  onNavigateListen,
  onNavigateHome,
}: FooterProps) {
  return (
    <footer
      className={`bg-[#F5F0E6] text-[#2236E8] px-5 sm:px-8 pt-14 sm:pt-16 border-t border-[#2236E8]/15 ${
        hasNowPlayingBar ? 'pb-28 sm:pb-32' : 'pb-14 sm:pb-16'
      }`}
    >
      <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-end sm:justify-between gap-8">
        <div>
          <p className="font-display font-bold text-5xl sm:text-7xl md:text-8xl leading-[0.94] tracking-[-0.02em] text-[#2236E8] text-balance">
            Come and{' '}
            <span className="font-script font-normal text-[1.18em] text-[#EE6A2C]">
              listen.
            </span>
          </p>
          <p className="mt-3 font-serif text-lg text-[#0E1A80]/85">
            Dhaka monsoon field recordings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          {onNavigateListen && (
            <button
              type="button"
              onClick={onNavigateListen}
              className="inline-flex min-h-[44px] items-center gap-3 rounded-full bg-[#2236E8] px-6 py-2.5 font-serif text-lg text-[#FFFFFF] hover:bg-[#0E1A80] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open the mixer</span>
              <span aria-hidden="true" className="text-[#EE6A2C]">
                →
              </span>
            </button>
          )}
          {onNavigateHome && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex min-h-[44px] items-center gap-3 rounded-full border border-[#2236E8]/35 px-6 py-2.5 font-serif text-lg text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span aria-hidden="true" className="text-[#B8430F]">
                ←
              </span>
              <span>Back to Dhaka</span>
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}

