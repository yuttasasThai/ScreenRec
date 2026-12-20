import {
  Camera,
  FolderOpen,
  Mic,
  MicOff,
  Pause,
  Play,
  SwitchCamera,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  MAX_RECORDING_SECONDS,
  type CameraFacing,
  type CameraStatus,
  type RecorderStatus,
} from '../types/studio';
import { formatTime } from '../utils/media';

interface ControlDockProps {
  recorderStatus: RecorderStatus;
  elapsedSec: number;
  canPause: boolean;
  cameraFacing: CameraFacing;
  cameraStatus: CameraStatus;
  micEnabled: boolean;
  micLevel: number;
  clipAudioEnabled: boolean;
  hasClip: boolean;
  hasFallbackVideo?: boolean;
  takesCount: number;
  onRecordClick: () => void;
  onTogglePause: () => void;
  onToggleMic: () => void;
  onToggleClipAudio: () => void;
  onToggleFacing: () => void;
  onOpenCamera: () => void;
  onOpenTakes: () => void;
}

export function ControlDock({
  recorderStatus,
  elapsedSec,
  canPause,
  cameraFacing,
  cameraStatus,
  micEnabled,
  micLevel,
  clipAudioEnabled,
  hasClip,
  hasFallbackVideo = false,
  takesCount,
  onRecordClick,
  onTogglePause,
  onToggleMic,
  onToggleClipAudio,
  onToggleFacing,
  onOpenCamera,
  onOpenTakes,
}: ControlDockProps) {
  const isRecording = recorderStatus === 'recording';
  const isPaused = recorderStatus === 'paused';
  const isActiveRec = isRecording || isPaused;
  const isFinalizing = recorderStatus === 'finalizing';

  const remainingSec = Math.max(0, MAX_RECORDING_SECONDS - Math.floor(elapsedSec));
  const progressPct = Math.min(100, (elapsedSec / MAX_RECORDING_SECONDS) * 100);
  const isWarning = remainingSec <= 15 && remainingSec > 5;
  const isUrgent = remainingSec <= 5;

  const canStart = hasClip || cameraStatus === 'active' || hasFallbackVideo;

  return (
    <footer className="relative shrink-0 border-t border-[#222228] bg-[#101014]/95 backdrop-blur-md px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] z-20">
      {/* Slim 90-second progress bar along top edge while recording */}
      {isActiveRec && (
        <div
          className="absolute inset-x-0 top-0 h-[3px] bg-white/10 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className={`h-full transition-[width] duration-300 ease-linear ${
              isPaused
                ? 'bg-[#f59e0b]'
                : isUrgent
                ? 'bg-[#ef4444]'
                : isWarning
                ? 'bg-[#f59e0b]'
                : 'bg-[#ef4444]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Dedicated active recording countdown line above controls — zero overlap on any phone width */}
      {(isActiveRec || isFinalizing) && (
        <div className="flex items-center justify-center gap-2 pb-2 font-mono text-xs tabular-nums font-semibold">
          {isFinalizing ? (
            <span className="text-[#d4d4dc]">กำลังรวมวีดีโอ...</span>
          ) : (
            <>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isRecording ? 'bg-[#ef4444] animate-pulse' : 'bg-[#f59e0b]'
                }`}
                aria-hidden="true"
              />
              <span
                className={
                  isPaused
                    ? 'text-[#fcd34d]'
                    : isUrgent
                    ? 'text-[#f87171]'
                    : isWarning
                    ? 'text-[#fcd34d]'
                    : 'text-[#f4f4f6]'
                }
              >
                เหลือ {formatTime(remainingSec)}
              </span>
              <span aria-hidden="true" className="text-[#4a4a57]">·</span>
              <span className="font-sans font-medium text-[#b4b4c0]">
                {isRecording ? `${formatTime(elapsedSec)} / ${formatTime(MAX_RECORDING_SECONDS)}` : 'พักการบันทึก'}
              </span>
            </>
          )}
        </div>
      )}

      <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
        {/* Left audio controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 justify-start min-w-0">
          <button
            type="button"
            onClick={onToggleMic}
            className={`relative min-h-[42px] min-w-[42px] sm:px-3.5 flex items-center justify-center gap-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              micEnabled
                ? 'bg-[#1a1a22] border-[#2b2b36] text-[#f4f4f6] hover:bg-[#23232d]'
                : 'bg-[#2a1719] border-[#4b2226] text-[#fca5a5] hover:bg-[#361c1f]'
            }`}
            title={micEnabled ? 'ปิดไมโครโฟน' : 'เปิดไมโครโฟน'}
            aria-label={micEnabled ? 'ปิดไมโครโฟน' : 'เปิดไมโครโฟน'}
          >
            {micEnabled ? <Mic className="w-4 h-4 shrink-0" /> : <MicOff className="w-4 h-4 shrink-0" />}
            <span className="hidden md:inline">ไมค์</span>
            {micEnabled && cameraStatus === 'active' && (
              <span
                className="hidden sm:block w-1 h-4 rounded-full bg-white/15 overflow-hidden relative"
                aria-hidden="true"
              >
                <span
                  className="absolute bottom-0 inset-x-0 bg-[#22c55e] rounded-full transition-transform duration-75 origin-bottom"
                  style={{ transform: `scaleY(${Math.max(0.08, micLevel)})`, height: '100%' }}
                />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleClipAudio}
            disabled={!hasClip}
            className={`min-h-[42px] min-w-[42px] sm:px-3.5 flex items-center justify-center gap-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed ${
              clipAudioEnabled
                ? 'bg-[#1a1a22] border-[#2b2b36] text-[#f4f4f6] hover:bg-[#23232d]'
                : 'bg-[#2a1719] border-[#4b2226] text-[#fca5a5] hover:bg-[#361c1f]'
            }`}
            title={clipAudioEnabled ? 'ปิดเสียงคลิป' : 'เปิดเสียงคลิป'}
            aria-label={clipAudioEnabled ? 'ปิดเสียงคลิป' : 'เปิดเสียงคลิป'}
          >
            {clipAudioEnabled ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden md:inline">เสียงคลิป</span>
          </button>
        </div>

        {/* Center primary Record shutter anchor */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-3 shrink-0">
          {isActiveRec && canPause && (
            <button
              type="button"
              onClick={onTogglePause}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1f1f27] hover:bg-[#2a2a35] border border-[#32323e] flex items-center justify-center text-[#f4f4f6] transition-colors shrink-0"
              title={isPaused ? 'บันทึกต่อ' : 'พักการบันทึก'}
              aria-label={isPaused ? 'บันทึกต่อ' : 'พักการบันทึก'}
            >
              {isPaused ? (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              ) : (
                <Pause className="w-4 h-4 fill-current" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onRecordClick}
            disabled={isFinalizing || (!isActiveRec && !canStart)}
            aria-label={isActiveRec ? 'หยุดบันทึกวีดีโอ' : 'เริ่มบันทึกวีดีโอ'}
            title={isActiveRec ? 'หยุดบันทึกวีดีโอ' : 'เริ่มบันทึกวีดีโอ'}
            className={`relative w-[58px] h-[58px] sm:w-[66px] sm:h-[66px] rounded-full flex items-center justify-center border-[3px] transition-all duration-150 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
              isRecording
                ? 'border-[#ef4444]'
                : isPaused
                ? 'border-[#f59e0b]'
                : 'border-[#e4e4ea] hover:border-white'
            }`}
          >
            <span
              className={`block transition-all duration-150 ${
                isActiveRec
                  ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[#ef4444]'
                  : 'w-[44px] h-[44px] sm:w-[52px] sm:h-[52px] rounded-full bg-[#ef4444] hover:bg-[#dc2626]'
              }`}
            />
          </button>
        </div>

        {/* Right camera & takes controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 justify-end min-w-0">
          {cameraStatus === 'active' ? (
            <button
              type="button"
              onClick={onToggleFacing}
              className="min-h-[42px] min-w-[42px] sm:px-3.5 flex items-center justify-center gap-2 rounded-xl bg-[#1a1a22] hover:bg-[#23232d] border border-[#2b2b36] text-[#f4f4f6] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              title="สลับกล้องหน้า / กล้องหลัง"
              aria-label="สลับกล้องหน้าหรือกล้องหลัง"
            >
              <SwitchCamera className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">
                {cameraFacing === 'user' ? 'กล้องหน้า' : 'กล้องหลัง'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCamera}
              className="min-h-[42px] min-w-[42px] sm:px-3.5 flex items-center justify-center gap-2 rounded-xl bg-[#1a1a22] hover:bg-[#23232d] border border-[#2b2b36] text-[#f4f4f6] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              title="เปิดกล้อง"
              aria-label="เปิดกล้อง"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">เปิดกล้อง</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenTakes}
            disabled={takesCount === 0}
            className="min-h-[42px] px-2.5 sm:px-3.5 flex items-center justify-center gap-1.5 rounded-xl bg-[#1a1a22] hover:bg-[#23232d] border border-[#2b2b36] text-[#f4f4f6] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
            title="ดูวีดีโอที่บันทึกไว้"
            aria-label="ดูวีดีโอที่บันทึกไว้"
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span className="font-mono text-xs tabular-nums">{takesCount}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
