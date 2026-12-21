import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  MAX_RECORDING_SECONDS,
  VIDEO_RES_ORDER,
  VIDEO_RES_PRESETS,
  type FitMode,
  type VideoResId,
} from '../types/studio';
import { formatTime } from '../utils/media';

interface ClipPaneProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  clipUrl: string | null;
  clipName: string | null;
  fit: FitMode;
  sideLabel: string;
  clipIndexLabel?: string;
  resolutionBadge?: string;
  resolution?: VideoResId;
  onResolutionChange?: (res: VideoResId) => void;
  isRecording: boolean;
  audioEnabled: boolean;
  speakerVolume?: number;
  onSpeakerVolumeChange?: (volume: number) => void;
  onToggleAudio: () => void;
  onToggleFit: () => void;
  onSelectFile: (file: File) => void;
  onSelectMultipleFiles?: (files: File[]) => void;
  onFloatWindow?: () => void;
  onRemoveClip: () => void;
  onMetadataDimensions?: (dims: { width: number; height: number } | null) => void;
}

export function ClipPane({
  videoRef,
  clipUrl,
  clipName,
  fit,
  sideLabel,
  clipIndexLabel = 'คลิป',
  resolutionBadge,
  resolution = 'vga',
  onResolutionChange,
  isRecording,
  audioEnabled,
  speakerVolume = 1,
  onSpeakerVolumeChange,
  onToggleAudio,
  onToggleFit,
  onSelectFile,
  onSelectMultipleFiles,
  onFloatWindow,
  onRemoveClip,
  onMetadataDimensions,
}: ClipPaneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastUiTimeRef = useRef<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLooping, setIsLooping] = useState(false);

  // Sync speaker volume directly to the video element in real time
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, speakerVolume));
    el.volume = clamped;
  }, [clipUrl, speakerVolume, videoRef]);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 1 && onSelectMultipleFiles) {
      onSelectMultipleFiles(files);
    } else if (files[0]) {
      onSelectFile(files[0]);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []).filter((f) => f.type.startsWith('video/'));
    if (files.length > 1 && onSelectMultipleFiles) {
      onSelectMultipleFiles(files);
    } else if (files[0]) {
      onSelectFile(files[0]);
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el || !clipUrl) return;
    if (el.paused) {
      if (el.ended) el.currentTime = 0;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartClip = () => {
    const el = videoRef.current;
    if (!el || !clipUrl) return;
    el.currentTime = 0;
    if (el.paused) {
      el.play().catch(() => {});
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el) return;
    const next = parseFloat(e.target.value);
    el.currentTime = next;
    setCurrentTime(next);
  };

  return (
    <section
      aria-label="ฝั่งคลิปวีดีโอ"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative w-full h-full bg-[#111116] overflow-hidden group select-none ${
        isDragging ? 'ring-2 ring-inset ring-[#ef4444]' : ''
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        multiple={Boolean(onSelectMultipleFiles)}
        className="hidden"
        onChange={handleFileChange}
      />

      {clipUrl ? (
        <>
          <video
            ref={videoRef}
            src={clipUrl}
            playsInline
            disableRemotePlayback
            loop={isLooping}
            muted={!audioEnabled}
            preload="auto"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              vid.volume = Math.max(0, Math.min(1, speakerVolume));
              setDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
              lastUiTimeRef.current = 0;
              setCurrentTime(0);
              setIsPlaying(false);
              if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                onMetadataDimensions?.({ width: vid.videoWidth, height: vid.videoHeight });
              }
            }}
            onTimeUpdate={(e) => {
              const next = e.currentTarget.currentTime;
              if (Math.abs(next - lastUiTimeRef.current) >= 0.4 || next === 0) {
                lastUiTimeRef.current = next;
                setCurrentTime(next);
              }
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            className={`w-full h-full cursor-pointer [transform:translateZ(0)] ${
              fit === 'cover' ? 'object-cover' : 'object-contain'
            }`}
          />

          {/* Top scrim with clean unboxed label & quick actions */}
          <div className="pointer-events-none absolute inset-x-0 top-0 p-2.5 sm:p-4 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-white/95 drop-shadow-sm whitespace-nowrap">
                <span>{clipIndexLabel}</span>
                <span aria-hidden="true" className="text-white/45">·</span>
                <span className="text-white/75">{sideLabel}</span>
                {resolutionBadge && (
                  <span className="font-mono text-[10px] text-[#38bdf8] bg-black/50 px-1.5 py-0.5 rounded">
                    {resolutionBadge}
                  </span>
                )}
              </div>
              {clipName && (
                <p className="text-[10px] sm:text-[11px] text-white/65 truncate max-w-[90px] sm:max-w-[200px] mt-0.5">
                  {clipName}
                </p>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1 shrink-0">
              {onFloatWindow && (
                <button
                  type="button"
                  onClick={onFloatWindow}
                  className="min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white/90 transition-colors backdrop-blur-sm"
                  title="แยกเป็นหน้าต่างลอย (ลากและปรับขนาดได้)"
                  aria-label="แยกเป็นหน้าต่างลอย"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={openPicker}
                disabled={isRecording}
                className="min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:px-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-black/55 hover:bg-black/80 text-white/90 text-xs font-medium transition-colors backdrop-blur-sm disabled:opacity-40"
                title="เปลี่ยนคลิปวีดีโอ"
                aria-label="เปลี่ยนคลิปวีดีโอ"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">เปลี่ยน</span>
              </button>
              <button
                type="button"
                onClick={onToggleFit}
                className="min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white/90 transition-colors backdrop-blur-sm"
                title={fit === 'cover' ? 'แสดงเต็มเฟรม (Contain)' : 'ขยายเต็มพื้นที่ (Cover)'}
                aria-label={fit === 'cover' ? 'แสดงเต็มเฟรม' : 'ขยายเต็มพื้นที่'}
              >
                {fit === 'cover' ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
              {!isRecording && (
                <button
                  type="button"
                  onClick={onRemoveClip}
                  className="hidden sm:flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-black/55 hover:bg-[#ef4444]/85 text-white/85 hover:text-white transition-colors backdrop-blur-sm"
                  title="นำคลิปออก"
                  aria-label="นำคลิปออก"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Bottom playback transport scrim */}
          <div className="absolute inset-x-0 bottom-0 p-2 sm:p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-col gap-1">
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.05}
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeek}
              aria-label="เลื่อนเวลาคลิป"
              className="studio-scrubber w-full h-3.5"
            />

            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="min-h-[32px] min-w-[32px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
                  title={isPlaying ? 'หยุดคลิปชั่วคราว' : 'เล่นคลิป'}
                  aria-label={isPlaying ? 'หยุดคลิปชั่วคราว' : 'เล่นคลิป'}
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={restartClip}
                  className="min-h-[32px] min-w-[32px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 hover:text-white transition-colors shrink-0"
                  title="เล่นใหม่ตั้งแต่ต้น"
                  aria-label="เล่นใหม่ตั้งแต่ต้น"
                >
                  <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="min-h-[32px] min-w-[32px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 hover:text-white transition-colors shrink-0"
                  title={audioEnabled && speakerVolume > 0 ? 'ปิดเสียงคลิป' : 'เปิดเสียงคลิป'}
                  aria-label={audioEnabled && speakerVolume > 0 ? 'ปิดเสียงคลิป' : 'เปิดเสียงคลิป'}
                >
                  {audioEnabled && speakerVolume > 0 ? (
                    <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f87171]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsLooping((prev) => !prev)}
                  className={`hidden sm:flex min-h-[34px] px-2 items-center rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    isLooping
                      ? 'bg-white/20 text-white'
                      : 'text-white/65 hover:text-white hover:bg-white/10'
                  }`}
                  title="เล่นวนซ้ำ"
                >
                  วนซ้ำ
                </button>
              </div>

              <span className="font-mono text-[10px] sm:text-xs tabular-nums text-white/85 whitespace-nowrap shrink-0">
                {formatTime(currentTime)}
                <span className="hidden sm:inline">
                  {' '}<span className="text-white/40">/</span> {formatTime(duration)}
                </span>
              </span>
            </div>

            {onSpeakerVolumeChange && (
              <div className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-black/50 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="text-white/90 hover:text-white shrink-0"
                  aria-label={audioEnabled && speakerVolume > 0 ? 'ปิดเสียงลำโพงคลิป' : 'เปิดเสียงลำโพงคลิป'}
                >
                  {audioEnabled && speakerVolume > 0 ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#38bdf8]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#f87171]" />
                  )}
                </button>
                <span className="text-[10px] text-white/80 whitespace-nowrap shrink-0 hidden sm:inline">
                  ลำโพงวีดีโอ
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={audioEnabled ? Math.round(speakerVolume * 100) : 0}
                  onChange={(e) => {
                    const pct = Number(e.target.value);
                    if (!audioEnabled && pct > 0) onToggleAudio();
                    onSpeakerVolumeChange(pct / 100);
                  }}
                  aria-label={`ระดับเสียงลำโพง${clipIndexLabel}`}
                  className="flex-1 min-w-0 h-1.5 rounded-lg bg-white/25 accent-[#38bdf8] cursor-pointer"
                />
                <span className="font-mono text-[10px] tabular-nums text-white/90 w-8 text-right shrink-0">
                  {audioEnabled ? Math.round(speakerVolume * 100) : 0}%
                </span>
              </div>
            )}

            {onResolutionChange && (
              <div
                className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-black/50 backdrop-blur-sm overflow-x-auto"
                role="group"
                aria-label={`ความละเอียด${clipIndexLabel}`}
              >
                <span className="text-[10px] text-white/70 whitespace-nowrap shrink-0 hidden sm:inline pr-0.5">
                  ความชัด
                </span>
                {VIDEO_RES_ORDER.map((opt) => {
                  const active = resolution === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onResolutionChange(opt)}
                      className={`flex-1 min-w-[28px] h-5 px-0.5 rounded font-mono text-[8px] sm:text-[10px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#38bdf8] text-[#081018]'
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
      ) : (
        /* Clean empty clip loader state */
        <div
          onClick={openPicker}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPicker();
            }
          }}
          className={`w-full h-full flex flex-col items-center justify-center p-3 sm:p-8 text-center cursor-pointer transition-colors ${
            isDragging ? 'bg-[#ef4444]/10' : 'bg-[#121218] hover:bg-[#17171f]'
          }`}
        >
          {/* Quiet top corner label */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 sm:top-4 sm:left-4 flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9898a3] whitespace-nowrap">
            <span>คลิป</span>
            <span aria-hidden="true" className="text-[#4a4a57]">·</span>
            <span>{sideLabel}</span>
          </div>

          <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#1c1c24] border border-[#2a2a35] flex items-center justify-center text-[#d4d4dc] mb-2.5 sm:mb-4 shrink-0">
            <Film className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>

          <h2 className="text-xs sm:text-base font-semibold text-[#f4f4f6] mb-1 leading-tight">
            {isDragging ? 'วางไฟล์วีดีโอที่นี่' : 'โหลดคลิปวีดีโอ'}
          </h2>
          <p className="text-[11px] sm:text-xs text-[#9898a3] max-w-[180px] leading-snug mb-3.5 sm:mb-5">
            แตะเพื่อเลือกไฟล์ หรือลากคลิปมาวาง
          </p>

          <span className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>เลือกวีดีโอ</span>
          </span>

          <p className="text-[10px] sm:text-[11px] text-[#6d6d7a] mt-3 sm:mt-4">
            MP4 · MOV · WebM · ไม่เกิน {MAX_RECORDING_SECONDS} วินาที
          </p>
        </div>
      )}
    </section>
  );
}
