import { ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { ASPECT_PRESETS, type AspectPresetId } from '../types/studio';
import { APP_VERSION } from '../version';
import { PWAInstallButton } from './PWAInstallButton';

interface StudioHeaderProps {
  aspectId: AspectPresetId;
  onAspectChange: (id: AspectPresetId) => void;
  onSwapSides: () => void;
  onOpenAdmin?: () => void;
  hideAdminButton?: boolean;
  adminExpiredBadge?: number;
  disabled?: boolean;
}

const PRESET_ORDER: AspectPresetId[] = ['16:9', '1:1', '9:16'];

export function StudioHeader({
  aspectId,
  onAspectChange,
  onSwapSides,
  onOpenAdmin,
  hideAdminButton = false,
  adminExpiredBadge = 0,
  disabled = false,
}: StudioHeaderProps) {
  return (
    <header className="shrink-0 h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 border-b border-[#222228] bg-[#0c0c0e]/95 backdrop-blur-md z-20">
      {/* Brand wordmark + version */}
      <div className="flex items-baseline gap-1.5 whitespace-nowrap shrink-0 select-none">
        <span className="font-display text-lg sm:text-[22px] font-bold tracking-tight text-[#f4f4f6]">
          views rec<span className="text-[#ef4444]">.</span>
        </span>
        <span
          className="font-mono text-[10px] sm:text-[11px] tabular-nums text-[#7c7c8a]"
          title={`เวอร์ชันปัจจุบัน ${APP_VERSION}`}
        >
          {APP_VERSION}
        </span>
      </div>

      {/* Stage aspect ratio segmented control */}
      <div
        className="flex items-center gap-0.5 p-1 rounded-lg bg-[#16161b] border border-[#24242c]"
        role="group"
        aria-label="สัดส่วนหน้าจอวีดีโอ"
      >
        {PRESET_ORDER.map((id) => {
          const preset = ASPECT_PRESETS[id];
          const active = aspectId === id;
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => onAspectChange(id)}
              className={`min-h-[30px] sm:min-h-[32px] px-2 sm:px-3 text-[11px] sm:text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#2a2a33] text-white'
                  : 'text-[#9898a3] hover:text-[#e4e4ea]'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Right actions: PWA install, Swap sides, Admin lock */}
      <div className="flex items-center gap-1.5 shrink-0">
        <PWAInstallButton />

        <button
          type="button"
          onClick={onSwapSides}
          className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:px-3 flex items-center justify-center gap-2 rounded-lg text-xs sm:text-sm font-medium text-[#d4d4dc] hover:text-white bg-[#16161b] hover:bg-[#1f1f26] border border-[#24242c] transition-colors whitespace-nowrap shrink-0"
          title="สลับฝั่งซ้าย-ขวา"
          aria-label="สลับฝั่งซ้าย-ขวา"
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">สลับฝั่ง</span>
        </button>

        {!hideAdminButton && onOpenAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="relative min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white bg-[#16161b] hover:bg-[#1f1f26] border border-[#24242c] transition-colors shrink-0"
            title="ผู้ดูแลระบบ"
            aria-label="ผู้ดูแลระบบ"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {adminExpiredBadge > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#ef4444] text-white text-[10px] font-mono font-bold flex items-center justify-center leading-none">
                {adminExpiredBadge}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
