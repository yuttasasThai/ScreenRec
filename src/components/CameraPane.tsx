import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FlipHorizontal2,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  VIDEO_RES_ORDER,
  VIDEO_RES_PRESETS,
  type CameraFacing,
  type CameraStatus,
  type FitMode,
  type VideoResId,
} from '../types/studio';

interface CameraPaneProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage: string | null;
  hasAudioTrack: boolean;
  facing: CameraFacing;
  mirror: boolean;
  fit: FitMode;
  sideLabel: string;
  fallbackClipUrl: string | null;
  fallbackResolution?: VideoResId;
  onFallbackResolutionChange?: (res: VideoResId) => void;
  micEnabled?: boolean;
  micVolume?: number; // 0..2
  cameraSpeakerVolume?: number; // 0..1
  onToggleMic?: () => void;
  onMicVolumeChange?: (val: number) => void;
  onCameraSpeakerVolumeChange?: (val: number) => void;
  onToggleFacing: () => void;
  onSelectFacing: (facing: CameraFacing) => void;
  onToggleMirror: () => void;
  onToggleFit: () => void;
  onStartCamera: (overrideFacing?: CameraFacing) => void;
  onCaptureFallbackFile: (file: File) => void;
  onClearFallbackClip: () => void;
  onFloatWindow?: () => void;
}

export function CameraPane({
  videoRef,
  stream,
  status,
  errorMessage,
  hasAudioTrack,
  facing,
  mirror,
  fit,
  sideLabel,
  fallbackClipUrl,
  fallbackResolution = 'vga',
  onFallbackResolutionChange,
  micEnabled = true,
  micVolume = 1,
  cameraSpeakerVolume = 0,
  onToggleMic,
  onMicVolumeChange,
  onCameraSpeakerVolumeChange,
  onToggleFacing,
  onSelectFacing,
  onToggleMirror,
  onToggleFit,
  onStartCamera,
  onCaptureFallbackFile,
  onClearFallbackClip,
  onFloatWindow,
}: CameraPaneProps) {
  const captureInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [fallbackPlaying, setFallbackPlaying] = useState(false);

  const usingFallbackVideo = Boolean(fallbackClipUrl) && status !== 'active';

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (usingFallbackVideo && fallbackClipUrl) {
      if (el.srcObject) {
        el.srcObject = null;
      }
      if (el.src !== fallbackClipUrl) {
        el.src = fallbackClipUrl;
      }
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
  }, [fallbackClipUrl, stream, usingFallbackVideo, videoRef]);

  const facingLabel = facing === 'user' ? 'กล้องหน้า' : 'กล้องหลัง';

  const handleCaptureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onCaptureFallbackFile(file);
    }
    e.target.value = '';
  };

  const toggleFallbackPlay = () => {
    const el = videoRef.current;
    if (!el || !usingFallbackVideo) return;
    if (el.paused) {
      if (el.ended) el.currentTime = 0;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartFallback = () => {
    const el = videoRef.current;
    if (!el || !usingFallbackVideo) return;
    el.currentTime = 0;
    if (el.paused) el.play().catch(() => {});
  };

  return (
    <section
      aria-label="ฝั่งกล้องวีดีโอ"
      className="relative w-full h-full bg-[#111116] overflow-hidden select-none"
    >
      {/* Hidden native mobile camera capture input & video-replace-camera file picker */}
      <input
        ref={captureInputRef}
        type="file"
        accept="video/*"
        capture={facing}
        className="hidden"
        onChange={handleCaptureChange}
      />
      <input
        ref={videoFileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleCaptureChange}
      />

      {/* Video element stays mounted for both live stream and fallback captured clip */}
      <video
        ref={videoRef}
        autoPlay={status === 'active'}
        playsInline
        muted={status === 'active'}
        onClick={usingFallbackVideo ? toggleFallbackPlay : undefined}
        onPlay={() => setFallbackPlaying(true)}
        onPause={() => setFallbackPlaying(false)}
        onEnded={() => setFallbackPlaying(false)}
        className={`w-full h-full transition-opacity duration-200 ${
          fit === 'cover' ? 'object-cover' : 'object-contain'
        } ${mirror && status === 'active' ? 'scale-x-[-1]' : ''} ${
          status === 'active' || usingFallbackVideo
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        } ${usingFallbackVideo ? 'cursor-pointer' : ''}`}
      />

      {/* Live camera overlays */}
      {status === 'active' && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 p-2.5 sm:p-4 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-white/95 drop-shadow-sm whitespace-nowrap">
                <span>{facingLabel}</span>
                <span aria-hidden="true" className="text-white/45">·</span>
                <span className="text-white/75">{sideLabel}</span>
              </div>
              {!hasAudioTrack && (
                <p className="text-[10px] text-[#fcd34d] mt-0.5 leading-tight">
                  ไม่มีเสียงไมค์
                </p>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => videoFileInputRef.current?.click()}
                className="min-h-[34px] px-2.5 flex items-center gap-1 rounded-lg bg-[#2a1f10]/90 hover:bg-[#3b2c15] border border-[#614722] text-[#fde68a] text-[11px] font-medium transition-colors backdrop-blur-sm whitespace-nowrap"
                title="เปลี่ยนจากกล้องเป็นไฟล์วีดีโอเพื่อบันทึก 4 วีดีโอพร้อมกัน"
                aria-label="เปลี่ยนจากกล้องเป็นวีดีโอ"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>กล้อง→วีดีโอ</span>
              </button>
              {onFloatWindow && (
                <button
                  type="button"
                  onClick={onFloatWindow}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white/90 transition-colors backdrop-blur-sm"
                  title="ย้าย/ปรับขนาดหน้าต่างกล้อง"
                  aria-label="ย้ายหรือปรับขนาดหน้าต่างกล้อง"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMirror}
                className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-white/90 transition-colors backdrop-blur-sm ${
                  mirror ? 'bg-white/25' : 'bg-black/55 hover:bg-black/80'
                }`}
                title={mirror ? 'ปิดการกลับด้านภาพ' : 'กลับด้านภาพ (Mirror)'}
                aria-label={mirror ? 'ปิดการกลับด้านภาพ' : 'กลับด้านภาพ'}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleFit}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white/90 transition-colors backdrop-blur-sm"
                title={fit === 'cover' ? 'แสดงเต็มเฟรม (Contain)' : 'ขยายเต็มพื้นที่ (Cover)'}
                aria-label={fit === 'cover' ? 'แสดงเต็มเฟรม' : 'ขยายเต็มพื้นที่'}
              >
                {fit === 'cover' ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2 sm:p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-col gap-1.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onToggleFacing}
                className="pointer-events-auto min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-black/55 hover:bg-black/80 text-white text-[11px] sm:text-xs font-medium transition-colors backdrop-blur-sm whitespace-nowrap"
                aria-label="สลับกล้องหน้าหรือกล้องหลัง"
              >
                <SwitchCamera className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{facing === 'user' ? 'กล้องหลัง' : 'กล้องหน้า'}</span>
              </button>
            </div>

            {(onMicVolumeChange || onCameraSpeakerVolumeChange) && (
              <div className="pointer-events-auto flex flex-col gap-1 p-1.5 rounded-lg bg-black/55 backdrop-blur-sm">
                {onMicVolumeChange && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleMic}
                      className="text-white/90 hover:text-white shrink-0"
                      title={micEnabled && micVolume > 0 ? 'ปิดเสียงไมค์กล้อง' : 'เปิดเสียงไมค์กล้อง'}
                      aria-label={micEnabled && micVolume > 0 ? 'ปิดเสียงไมค์กล้อง' : 'เปิดเสียงไมค์กล้อง'}
                    >
                      {micEnabled && micVolume > 0 ? (
                        <Mic className="w-3.5 h-3.5 text-[#22c55e]" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 text-[#f87171]" />
                      )}
                    </button>
                    <span className="text-[10px] text-white/80 whitespace-nowrap shrink-0 hidden sm:inline w-10">
                      ไมค์
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      step={5}
                      value={micEnabled ? Math.round(micVolume * 100) : 0}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        if (!micEnabled && pct > 0) onToggleMic?.();
                        onMicVolumeChange(pct / 100);
                      }}
                      aria-label="ระดับเสียงไมค์ของกล้อง"
                      className="flex-1 min-w-0 h-1.5 rounded-lg bg-white/25 accent-[#22c55e] cursor-pointer"
                    />
                    <span className="font-mono text-[10px] tabular-nums text-white/90 w-9 text-right shrink-0">
                      {micEnabled ? Math.round(micVolume * 100) : 0}%
                    </span>
                  </div>
                )}

                {onCameraSpeakerVolumeChange && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onCameraSpeakerVolumeChange(cameraSpeakerVolume > 0 ? 0 : 0.6)
                      }
                      className="text-white/90 hover:text-white shrink-0"
                      title={cameraSpeakerVolume > 0 ? 'ปิดลำโพงกล้อง' : 'เปิดลำโพงกล้อง (แนะนำใส่หูฟัง)'}
                      aria-label={cameraSpeakerVolume > 0 ? 'ปิดลำโพงกล้อง' : 'เปิดลำโพงกล้อง'}
                    >
                      {cameraSpeakerVolume > 0 ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#f59e0b]" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-white/55" />
                      )}
                    </button>
                    <span className="text-[10px] text-white/80 whitespace-nowrap shrink-0 hidden sm:inline w-10">
                      ลำโพง
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(cameraSpeakerVolume * 100)}
                      onChange={(e) => onCameraSpeakerVolumeChange(Number(e.target.value) / 100)}
                      aria-label="ระดับเสียงลำโพงของกล้อง"
                      className="flex-1 min-w-0 h-1.5 rounded-lg bg-white/25 accent-[#f59e0b] cursor-pointer"
                    />
                    <span className="font-mono text-[10px] tabular-nums text-white/90 w-9 text-right shrink-0">
                      {Math.round(cameraSpeakerVolume * 100)}%
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Fallback captured camera video overlays */}
      {usingFallbackVideo && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 p-2.5 sm:p-4 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-white/95 whitespace-nowrap">
              <span>คลิปกล้อง</span>
              <span aria-hidden="true" className="text-white/45">·</span>
              <span className="text-white/75">{sideLabel}</span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => videoFileInputRef.current?.click()}
                className="min-h-[34px] px-2 flex items-center gap-1 rounded-lg bg-black/55 hover:bg-black/80 text-white/90 text-[11px] font-medium backdrop-blur-sm whitespace-nowrap"
                title="เปลี่ยนไฟล์วีดีโอ"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">เปลี่ยนคลิป</span>
              </button>
              <button
                type="button"
                onClick={() => captureInputRef.current?.click()}
                className="min-h-[34px] px-2 flex items-center gap-1 rounded-lg bg-black/55 hover:bg-black/80 text-white/90 text-[11px] font-medium backdrop-blur-sm whitespace-nowrap"
                title="ถ่ายคลิปกล้องใหม่"
              >
                <Video className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClearFallbackClip}
                className="min-h-[34px] px-2 flex items-center gap-1 rounded-lg bg-black/55 hover:bg-black/80 text-white/90 text-[11px] font-medium backdrop-blur-sm whitespace-nowrap"
                title="กลับไปเปิดกล้องสด"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-2 sm:p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleFallbackPlay}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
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
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 transition-colors"
                aria-label="เล่นใหม่ตั้งแต่ต้น"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            {onCameraSpeakerVolumeChange && (
              <div className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => onCameraSpeakerVolumeChange(cameraSpeakerVolume > 0 ? 0 : 0.8)}
                  className="text-white/90 shrink-0"
                  aria-label="เปิดหรือปิดเสียงลำโพงคลิปกล้อง"
                >
                  {cameraSpeakerVolume > 0 ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#f59e0b]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#f87171]" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(cameraSpeakerVolume * 100)}
                  onChange={(e) => onCameraSpeakerVolumeChange(Number(e.target.value) / 100)}
                  aria-label="ระดับเสียงลำโพงคลิปกล้อง"
                  className="flex-1 min-w-0 h-1.5 rounded-lg bg-white/25 accent-[#f59e0b] cursor-pointer"
                />
                <span className="font-mono text-[10px] tabular-nums text-white/90 w-9 text-right shrink-0">
                  {Math.round(cameraSpeakerVolume * 100)}%
                </span>
              </div>
            )}
            {onFallbackResolutionChange && (
              <div
                className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm overflow-x-auto"
                role="group"
                aria-label="ความละเอียดคลิปแทนกล้อง"
              >
                <span className="text-[10px] text-white/70 whitespace-nowrap shrink-0 hidden sm:inline pr-0.5">
                  ความชัด
                </span>
                {VIDEO_RES_ORDER.map((opt) => {
                  const active = fallbackResolution === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onFallbackResolutionChange(opt)}
                      className={`flex-1 min-w-[28px] h-5 px-0.5 rounded font-mono text-[8px] sm:text-[10px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#f59e0b] text-[#0c0c0e]'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {VIDEO_RES_PRESETS[opt].label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Starting state */}
      {status === 'starting' && !usingFallbackVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 sm:p-6 bg-[#121218] text-center">
          <Loader2 className="w-7 h-7 sm:w-8 sm:h-8 text-[#d4d4dc] animate-spin mb-2.5" />
          <p className="text-xs sm:text-sm font-medium text-[#e4e4ea]">กำลังเปิด{facingLabel}...</p>
          <p className="text-[11px] text-[#9898a3] mt-1 max-w-[190px] leading-snug">
            กดอนุญาตหากเบราว์เซอร์สอบถามสิทธิ์
          </p>
        </div>
      )}

      {/* Idle or error state — compact & readable even in narrow mobile split panes */}
      {(status === 'idle' || status === 'error') && !usingFallbackVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 sm:p-6 bg-[#121218] text-center overflow-y-auto">
          <div className="pointer-events-none absolute top-2.5 left-2.5 sm:top-4 sm:left-4 flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9898a3] whitespace-nowrap">
            <span>{facingLabel}</span>
            <span aria-hidden="true" className="text-[#4a4a57]">·</span>
            <span>{sideLabel}</span>
          </div>

          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[#1c1c24] border border-[#2a2a35] flex items-center justify-center text-[#d4d4dc] mb-2.5 sm:mb-3 shrink-0">
            {status === 'error' ? (
              <VideoOff className="w-5 h-5 sm:w-6 sm:h-6 text-[#f87171]" />
            ) : (
              <Camera className="w-5 h-5 sm:w-6 sm:h-6" />
            )}
          </div>

          <h2 className="text-xs sm:text-base font-semibold text-[#f4f4f6] mb-1 leading-tight">
            {status === 'error' ? 'เปิดกล้องสดไม่ได้' : 'เปิดกล้องวีดีโอ'}
          </h2>

          <p className="text-[11px] sm:text-xs text-[#9898a3] max-w-[230px] leading-snug mb-3">
            {errorMessage ?? 'เลือกกล้องหน้าหรือกล้องหลังแล้วกดเปิดกล้อง'}
          </p>

          {/* Front / Rear selector */}
          <div
            className="flex items-center gap-0.5 p-0.5 sm:p-1 rounded-lg sm:rounded-xl bg-[#1a1a22] border border-[#2a2a34] mb-2.5 sm:mb-3 shrink-0"
            role="group"
            aria-label="เลือกกล้อง"
          >
            <button
              type="button"
              onClick={() => onSelectFacing('user')}
              className={`min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-medium rounded-md sm:rounded-lg transition-colors whitespace-nowrap ${
                facing === 'user'
                  ? 'bg-[#2c2c38] text-white'
                  : 'text-[#9898a3] hover:text-white'
              }`}
            >
              หน้า
            </button>
            <button
              type="button"
              onClick={() => onSelectFacing('environment')}
              className={`min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-medium rounded-md sm:rounded-lg transition-colors whitespace-nowrap ${
                facing === 'environment'
                  ? 'bg-[#2c2c38] text-white'
                  : 'text-[#9898a3] hover:text-white'
              }`}
            >
              หลัง
            </button>
          </div>

          <button
            type="button"
            onClick={() => onStartCamera(facing)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3.5 sm:px-5 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {status === 'error' ? (
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Camera className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{status === 'error' ? 'ลองเปิดอีกครั้ง' : `เปิด${facingLabel}`}</span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
            <button
              type="button"
              onClick={() => videoFileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#1d1d26] hover:bg-[#262632] border border-[#2f2f3c] text-[#e4e4ea] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 shrink-0 text-[#38bdf8]" />
              <span>เลือกวีดีโอแทนกล้อง</span>
            </button>

            {status === 'error' && (
              <button
                type="button"
                onClick={() => captureInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#1d1d26] hover:bg-[#262632] border border-[#2f2f3c] text-[#e4e4ea] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span>ถ่ายจากกล้องมือถือ</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
