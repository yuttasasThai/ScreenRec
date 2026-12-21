import { useEffect, useRef, useState } from 'react';
import {
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  VIDEO_RES_ORDER,
  VIDEO_RES_PRESETS,
  type FitMode,
  type PipRect,
  type VideoResId,
} from '../types/studio';

interface FloatingVideoWindowProps {
  videoRef: (el: HTMLVideoElement | null) => void;
  clipUrl: string;
  clipName: string;
  titleLabel: string;
  fit: FitMode;
  rect: PipRect;
  zIndex?: number;
  audioEnabled: boolean;
  speakerVolume: number; // global clip speaker volume 0..1
  slotVolume: number; // per-clip volume multiplier 0..1
  isRecording?: boolean;
  resolutionBadge?: string;
  resolution?: VideoResId;
  onResolutionChange?: (res: VideoResId) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onChangeRect: (next: PipRect) => void;
  onFocus?: () => void;
  onToggleFit: () => void;
  onToggleAudio: () => void;
  onSlotVolumeChange: (nextVolume: number) => void;
  onReplaceFile: (file: File) => void;
  onDockToBase?: () => void;
  onRemove: () => void;
  onMetadataDimensions?: (dims: { width: number; height: number } | null) => void;
}

const MIN_SIZE = 0.16;
const MAX_SIZE = 0.98;

export function FloatingVideoWindow({
  videoRef,
  clipUrl,
  clipName,
  titleLabel,
  fit,
  rect,
  zIndex = 18,
  audioEnabled,
  speakerVolume,
  slotVolume,
  isRecording = false,
  resolutionBadge,
  resolution = 'vga',
  onResolutionChange,
  containerRef,
  onChangeRect,
  onFocus,
  onToggleFit,
  onToggleAudio,
  onSlotVolumeChange,
  onReplaceFile,
  onDockToBase,
  onRemove,
  onMetadataDimensions,
}: FloatingVideoWindowProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isInteracting, setIsInteracting] = useState<'move' | 'resize' | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);

  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    originRect: PipRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const bindVideoRef = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    videoRef(el);
  };

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, speakerVolume * slotVolume));
  }, [clipUrl, slotVolume, speakerVolume]);

  const startPointerAction = (mode: 'move' | 'resize', e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, input')) return;

    const stage = containerRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onFocus?.();
    setIsInteracting(mode);

    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      originRect: rect,
      stageW: bounds.width,
      stageH: bounds.height,
    };
  };

  const movePointerAction = (e: React.PointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!ds) return;
    e.stopPropagation();

    const dx = (e.clientX - ds.startX) / ds.stageW;
    const dy = (e.clientY - ds.startY) / ds.stageH;

    if (ds.mode === 'move') {
      const nextX = Math.max(0, Math.min(1 - ds.originRect.w, ds.originRect.x + dx));
      const nextY = Math.max(0, Math.min(1 - ds.originRect.h, ds.originRect.y + dy));
      onChangeRect({
        ...ds.originRect,
        x: nextX,
        y: nextY,
      });
    } else {
      const nextW = Math.max(
        MIN_SIZE,
        Math.min(MAX_SIZE, 1 - ds.originRect.x, ds.originRect.w + dx)
      );
      const nextH = Math.max(
        MIN_SIZE,
        Math.min(MAX_SIZE, 1 - ds.originRect.y, ds.originRect.h + dy)
      );
      onChangeRect({
        ...ds.originRect,
        w: nextW,
        h: nextH,
      });
    }
  };

  const endPointerAction = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStateRef.current) return;
    e.stopPropagation();
    dragStateRef.current = null;
    setIsInteracting(null);
  };

  const nudgeSize = (delta: number) => {
    onFocus?.();
    const nextW = Math.max(MIN_SIZE, Math.min(MAX_SIZE, rect.w + delta));
    const nextH = Math.max(MIN_SIZE, Math.min(MAX_SIZE, rect.h + delta));
    const nextX = Math.max(0, Math.min(1 - nextW, rect.x));
    const nextY = Math.max(0, Math.min(1 - nextH, rect.y));
    onChangeRect({ x: nextX, y: nextY, w: nextW, h: nextH });
  };

  const togglePlay = () => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.paused) {
      if (el.ended) el.currentTime = 0;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartClip = () => {
    const el = localVideoRef.current;
    if (!el) return;
    el.currentTime = 0;
    if (el.paused) el.play().catch(() => {});
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onReplaceFile(file);
    e.target.value = '';
  };

  const effectiveAudioOn = audioEnabled && speakerVolume * slotVolume > 0;

  return (
    <div
      style={{
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.w * 100}%`,
        height: `${rect.h * 100}%`,
        zIndex,
      }}
      onPointerDown={(e) => startPointerAction('move', e)}
      onPointerMove={movePointerAction}
      onPointerUp={endPointerAction}
      onPointerCancel={endPointerAction}
      className={`absolute rounded-2xl overflow-hidden bg-[#101015] shadow-2xl touch-none select-none cursor-grab active:cursor-grabbing border ${
        isInteracting ? 'border-[#38bdf8] ring-1 ring-[#38bdf8]/60' : 'border-white/30'
      }`}
      aria-label={`หน้าต่างลอย${titleLabel} (ลากเพื่อย้ายหรือปรับขนาด)`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <video
        ref={bindVideoRef}
        src={clipUrl}
        playsInline
        disableRemotePlayback
        loop={isLooping}
        muted={!audioEnabled}
        preload="auto"
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          vid.volume = Math.max(0, Math.min(1, speakerVolume * slotVolume));
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            onMetadataDimensions?.({ width: vid.videoWidth, height: vid.videoHeight });
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        className={`w-full h-full pointer-events-none [transform:translateZ(0)] ${
          fit === 'cover' ? 'object-cover' : 'object-contain'
        }`}
      />

      {/* Top compact toolbar */}
      <div className="absolute inset-x-0 top-0 p-1.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0 pl-1 pointer-events-none">
          <span className="text-[10px] font-semibold text-white/95 truncate" title={clipName}>
            {titleLabel}
          </span>
          {resolutionBadge && (
            <span className="hidden sm:inline font-mono text-[9px] text-[#38bdf8] bg-black/50 px-1 rounded">
              {resolutionBadge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => nudgeSize(-0.08)}
            className="w-6 h-6 rounded-md bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
            title="ย่อหน้าต่าง"
            aria-label={`ย่อหน้าต่าง${titleLabel}`}
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => nudgeSize(0.08)}
            className="w-6 h-6 rounded-md bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
            title="ขยายหน้าต่าง"
            aria-label={`ขยายหน้าต่าง${titleLabel}`}
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isRecording}
            className="w-6 h-6 rounded-md bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors disabled:opacity-40"
            title="เปลี่ยนไฟล์วีดีโอ"
            aria-label={`เปลี่ยนไฟล์${titleLabel}`}
          >
            <Upload className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onToggleFit}
            className="w-6 h-6 rounded-md bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
            title={fit === 'cover' ? 'แสดงเต็มเฟรม' : 'ขยายเต็มกรอบ'}
            aria-label={`สลับสัดส่วน${titleLabel}`}
          >
            {fit === 'cover' ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          {onDockToBase && (
            <button
              type="button"
              onClick={onDockToBase}
              className="w-6 h-6 rounded-md bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
              title="กลับไปเป็นคลิปหลัก"
              aria-label="กลับไปเป็นคลิปหลัก"
            >
              <LayoutTemplate className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            disabled={isRecording}
            className="w-6 h-6 rounded-md bg-black/55 hover:bg-[#ef4444]/85 text-white flex items-center justify-center transition-colors disabled:opacity-40"
            title={`นำ${titleLabel}ออก`}
            aria-label={`นำ${titleLabel}ออก`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Live size readout while resizing/moving */}
      {isInteracting && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="px-2 py-0.5 rounded-md bg-black/75 border border-white/20 font-mono text-[10px] tabular-nums text-white">
            {Math.round(rect.w * 100)}% × {Math.round(rect.h * 100)}%
          </span>
        </div>
      )}

      {/* Bottom mini playback, speaker volume & per-window resolution controls */}
      <div className="absolute left-1.5 bottom-1.5 right-9 flex flex-col gap-1 bg-black/60 backdrop-blur-sm rounded-lg p-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={togglePlay}
            className="w-6 h-6 rounded-md bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
            aria-label={isPlaying ? 'หยุดชั่วคราว' : 'เล่น'}
          >
            {isPlaying ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={restartClip}
            className="w-6 h-6 rounded-md hover:bg-white/15 text-white/90 flex items-center justify-center transition-colors shrink-0"
            aria-label="เล่นใหม่"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            className="w-6 h-6 rounded-md hover:bg-white/15 text-white flex items-center justify-center transition-colors shrink-0"
            aria-label={effectiveAudioOn ? 'ปิดเสียงคลิป' : 'เปิดเสียงคลิป'}
          >
            {effectiveAudioOn ? (
              <Volume2 className="w-3 h-3 text-[#38bdf8]" />
            ) : (
              <VolumeX className="w-3 h-3 text-[#f87171]" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={audioEnabled ? Math.round(slotVolume * 100) : 0}
            onChange={(e) => {
              const pct = Number(e.target.value);
              if (!audioEnabled && pct > 0) onToggleAudio();
              onSlotVolumeChange(pct / 100);
            }}
            aria-label={`ระดับเสียงลำโพง${titleLabel}`}
            className="flex-1 min-w-[36px] h-1.5 rounded-lg bg-white/25 accent-[#38bdf8] cursor-pointer touch-auto"
          />
          <span className="font-mono text-[9px] tabular-nums text-white/90 w-7 text-right shrink-0">
            {audioEnabled ? Math.round(slotVolume * 100) : 0}%
          </span>
          <button
            type="button"
            onClick={() => setIsLooping((prev) => !prev)}
            className={`hidden sm:flex h-5 px-1.5 items-center rounded text-[9px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              isLooping ? 'bg-white/25 text-white' : 'text-white/70 hover:text-white'
            }`}
            title="เล่นวนซ้ำ"
          >
            วน
          </button>
        </div>

        {onResolutionChange && (
          <div
            className="flex items-center gap-0.5 overflow-x-auto"
            role="group"
            aria-label={`ความละเอียด${titleLabel}`}
          >
            {VIDEO_RES_ORDER.map((opt) => {
              const active = resolution === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onResolutionChange(opt)}
                  className={`flex-1 min-w-[24px] h-4 px-0.5 rounded font-mono text-[8px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#38bdf8] text-[#081018]'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {VIDEO_RES_PRESETS[opt].label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom-right corner resize handle */}
      <div
        onPointerDown={(e) => startPointerAction('resize', e)}
        onPointerMove={movePointerAction}
        onPointerUp={endPointerAction}
        onPointerCancel={endPointerAction}
        className="absolute right-0 bottom-0 w-9 h-9 flex items-end justify-end p-1.5 cursor-nwse-resize touch-none"
        title="ลากมุมนี้เพื่อปรับขนาด"
        aria-label={`ปรับขนาดหน้าต่าง${titleLabel}`}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
        >
          <path d="M11 2L2 11M11 6.5L6.5 11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
