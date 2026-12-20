import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Columns2,
  FlipHorizontal2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { CameraFacing, CameraStatus, FitMode, PipRect } from '../types/studio';

interface FloatingCameraWindowProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage: string | null;
  facing: CameraFacing;
  mirror: boolean;
  fit: FitMode;
  rect: PipRect;
  titleLabel: string;
  zIndex?: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onChangeRect: (next: PipRect) => void;
  onFocus?: () => void;
  onToggleMirror: () => void;
  onToggleFacing?: () => void;
  onStartCamera: (overrideFacing?: CameraFacing) => void;
  onCaptureFallbackFile?: (file: File) => void;
  onClearFallbackClip?: () => void;
  onDockToSplit?: () => void;
  onClose?: () => void;
  fallbackClipUrl?: string | null;
}

const MIN_SIZE = 0.2;
const MAX_SIZE = 0.96;

export function FloatingCameraWindow({
  videoRef,
  stream,
  status,
  errorMessage,
  facing,
  mirror,
  fit,
  rect,
  titleLabel,
  zIndex = 20,
  containerRef,
  onChangeRect,
  onFocus,
  onToggleMirror,
  onToggleFacing,
  onStartCamera,
  onCaptureFallbackFile,
  onClearFallbackClip,
  onDockToSplit,
  onClose,
  fallbackClipUrl = null,
}: FloatingCameraWindowProps) {
  const captureInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isInteracting, setIsInteracting] = useState(false);
  const [fallbackPlaying, setFallbackPlaying] = useState(false);

  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    originRect: PipRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const usingFallback = Boolean(fallbackClipUrl) && status !== 'active';

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (usingFallback && fallbackClipUrl) {
      if (el.srcObject) el.srcObject = null;
      if (el.src !== fallbackClipUrl) el.src = fallbackClipUrl;
      return;
    }

    if (el.src) {
      el.removeAttribute('src');
      el.load();
    }
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  }, [fallbackClipUrl, stream, usingFallback, videoRef]);

  const startPointerAction = (mode: 'move' | 'resize', e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;

    const stage = containerRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onFocus?.();
    setIsInteracting(true);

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
    setIsInteracting(false);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onCaptureFallbackFile) {
      onCaptureFallbackFile(file);
    }
    e.target.value = '';
  };

  const toggleFallbackPlay = () => {
    const el = videoRef.current;
    if (!el || !usingFallback) return;
    if (el.paused) {
      if (el.ended) el.currentTime = 0;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartFallback = () => {
    const el = videoRef.current;
    if (!el || !usingFallback) return;
    el.currentTime = 0;
    if (el.paused) el.play().catch(() => {});
  };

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
      className={`absolute rounded-2xl overflow-hidden bg-[#121218] shadow-2xl touch-none select-none cursor-grab active:cursor-grabbing border ${
        isInteracting ? 'border-[#ef4444] ring-1 ring-[#ef4444]/60' : 'border-white/30'
      }`}
      aria-label={`หน้าต่าง${titleLabel} (ลากเพื่อย้าย)`}
    >
      {/* Hidden capture and file pickers for fallback mode */}
      {onCaptureFallbackFile && (
        <>
          <input
            ref={captureInputRef}
            type="file"
            accept="video/*"
            capture={facing}
            className="hidden"
            onChange={handleFilePick}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleFilePick}
          />
        </>
      )}

      {/* Video feed */}
      <video
        ref={videoRef}
        autoPlay={status === 'active'}
        playsInline
        muted={status === 'active'}
        onPlay={() => setFallbackPlaying(true)}
        onPause={() => setFallbackPlaying(false)}
        onEnded={() => setFallbackPlaying(false)}
        className={`w-full h-full pointer-events-none ${
          fit === 'cover' ? 'object-cover' : 'object-contain'
        } ${mirror && status === 'active' ? 'scale-x-[-1]' : ''} ${
          status === 'active' || usingFallback ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top compact toolbar scrim */}
      <div className="absolute inset-x-0 top-0 p-1.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between gap-1">
        <span className="text-[10px] font-medium text-white/95 pl-1 truncate pointer-events-none">
          {usingFallback ? `คลิป${titleLabel}` : titleLabel}
        </span>

        <div className="flex items-center gap-0.5 shrink-0">
          {usingFallback && onClearFallbackClip && (
            <button
              type="button"
              onClick={onClearFallbackClip}
              className="w-7 h-7 rounded-lg bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
              title="สลับกลับเป็นกล้องสด"
              aria-label="สลับกลับเป็นกล้องสด"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          )}
          {onToggleFacing && status === 'active' && (
            <button
              type="button"
              onClick={onToggleFacing}
              className="w-7 h-7 rounded-lg bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
              title="สลับกล้องหน้า/หลัง"
              aria-label="สลับกล้องหน้า/หลัง"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
          )}
          {status === 'active' && (
            <button
              type="button"
              onClick={onToggleMirror}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                mirror ? 'bg-white/25 text-white' : 'bg-black/55 hover:bg-black/85 text-white/85'
              }`}
              title="กลับด้านภาพ"
              aria-label="กลับด้านภาพ"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onDockToSplit && (
            <button
              type="button"
              onClick={onDockToSplit}
              className="w-7 h-7 rounded-lg bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
              title="กลับเป็นแบบแบ่งครึ่ง"
              aria-label="กลับเป็นแบบแบ่งครึ่ง"
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg bg-black/55 hover:bg-[#ef4444]/85 text-white flex items-center justify-center transition-colors"
              title="ปิดกล้องนี้"
              aria-label="ปิดกล้องนี้"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Playback controls when displaying a captured/loaded fallback video clip */}
      {usingFallback && (
        <div className="absolute left-1.5 bottom-1.5 flex items-center gap-0.5">
          <button
            type="button"
            onClick={toggleFallbackPlay}
            className="w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
            aria-label={fallbackPlaying ? 'หยุดชั่วคราว' : 'เล่น'}
          >
            {fallbackPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={restartFallback}
            className="w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
            aria-label="เล่นใหม่"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Starting state inside floating window */}
      {status === 'starting' && !usingFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#121218]/95 p-2 pt-7 text-center pointer-events-none">
          <Loader2 className="w-5 h-5 text-[#e4e4ea] animate-spin mb-1.5" />
          <span className="text-[10px] text-[#c4c4d0]">กำลังเปิด{titleLabel}...</span>
        </div>
      )}

      {/* Idle or error state with practical dual-cam fallback options */}
      {(status === 'idle' || status === 'error') && !usingFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#121218]/95 p-2.5 pt-8 pb-6 text-center overflow-y-auto">
          {status === 'error' ? (
            <VideoOff className="w-4 h-4 text-[#f87171] mb-1 shrink-0" />
          ) : (
            <Camera className="w-4 h-4 text-[#c4c4d0] mb-1 shrink-0" />
          )}
          <p className="text-[10px] text-[#c4c4d0] leading-tight mb-2 max-w-[200px]">
            {errorMessage ?? `กดเปิด${titleLabel}`}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-1">
            {status === 'error' && onCaptureFallbackFile && (
              <>
                <button
                  type="button"
                  onClick={() => captureInputRef.current?.click()}
                  className="min-h-[28px] px-2.5 rounded-lg bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Video className="w-3 h-3" />
                  <span>ถ่าย{titleLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[28px] px-2 rounded-lg bg-[#23232e] hover:bg-[#2f2f3c] text-[#f4f4f6] text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Upload className="w-3 h-3" />
                  <span>เลือกคลิป</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onStartCamera(facing)}
              className={`min-h-[28px] px-2 rounded-lg text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                status === 'error' && onCaptureFallbackFile
                  ? 'bg-[#1a1a22] hover:bg-[#262632] text-[#c4c4d0]'
                  : 'bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] font-semibold'
              }`}
            >
              <RefreshCw className="w-3 h-3" />
              <span>{status === 'error' ? 'ลองใหม่' : 'เปิดกล้อง'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom-right corner resize handle — comfortable touch target */}
      <div
        onPointerDown={(e) => startPointerAction('resize', e)}
        onPointerMove={movePointerAction}
        onPointerUp={endPointerAction}
        onPointerCancel={endPointerAction}
        className="absolute right-0 bottom-0 w-9 h-9 flex items-end justify-end p-1.5 cursor-nwse-resize touch-none"
        title="ลากมุมนี้เพื่อปรับขนาด"
        aria-label="ปรับขนาดหน้าต่างกล้อง"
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
