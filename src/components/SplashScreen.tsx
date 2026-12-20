import { useEffect, useState } from 'react';
import { APP_CREDIT, APP_VERSION } from '../version';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
}

export function SplashScreen({ onFinish, durationMs = 3500 }: SplashScreenProps) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeAt = Math.max(400, durationMs - 400);
    const fadeTimer = window.setTimeout(() => setFading(true), fadeAt);
    const doneTimer = window.setTimeout(() => onFinish(), durationMs);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-[100] bg-[#0c0c0e] flex flex-col items-center justify-center px-6 transition-opacity duration-400 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="กำลังโหลดโปรแกรม views rec."
    >
      {/* Subtle studio radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(239, 68, 68, 0.14) 0%, rgba(12, 12, 14, 0) 58%)',
        }}
      />

      <div className="relative flex flex-col items-center text-center">
        {/* Blinking Recorded emblem */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center mb-7">
          <span
            className="absolute inset-0 rounded-full border border-[#ef4444]/35 animate-ping"
            style={{ animationDuration: '1.6s' }}
          />
          <span className="absolute inset-2 rounded-full border border-[#2c2c38] bg-[#131318]" />
          <div className="relative flex flex-col items-center justify-center gap-1.5">
            <span
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#ef4444] shadow-[0_0_28px_rgba(239,68,68,0.85)] animate-pulse"
              style={{ animationDuration: '0.85s' }}
            />
            <span className="font-mono text-[11px] font-semibold tracking-[0.26em] text-[#fca5a5] animate-pulse">
              REC
            </span>
          </div>
        </div>

        {/* App brand wordmark */}
        <div className="flex items-baseline gap-1.5 mb-2">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#f4f4f6]">
            views rec<span className="text-[#ef4444]">.</span>
          </h1>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#8e8e9c] mb-8">{APP_VERSION}</span>

        {/* Creator credit */}
        <p className="text-sm sm:text-base font-medium text-[#e4e4ea] tracking-wide">
          {APP_CREDIT}
        </p>

        {/* Smooth loading progress bar across 3.5s */}
        <div className="mt-6 w-48 sm:w-56 h-1 rounded-full bg-[#1e1e26] overflow-hidden">
          <div
            className="h-full bg-[#ef4444] rounded-full"
            style={{
              width: '100%',
              transformOrigin: 'left center',
              animation: `viewsRecSplashProgress ${durationMs}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
