import { SlidersHorizontal, X } from 'lucide-react';
import {
  CAMERA_RES_PRESETS,
  VIDEO_RES_ORDER,
  VIDEO_RES_PRESETS,
  type AspectPresetId,
  type CameraResId,
  type RecordingFps,
  type VideoResId,
} from '../types/studio';

interface ResolutionModalProps {
  isOpen: boolean;
  aspectId: AspectPresetId;
  cameraResId: CameraResId;
  videoResId: VideoResId;
  fps: RecordingFps;
  clipDimensions: { width: number; height: number } | null;
  loadedClipCount?: number;
  disabled?: boolean;
  onCameraResChange: (id: CameraResId) => void;
  onVideoResChange: (id: VideoResId) => void;
  onFpsChange: (fps: RecordingFps) => void;
  onLowerAllClips?: (id: VideoResId) => void;
  onClose: () => void;
}

const CAMERA_RES_ORDER: CameraResId[] = ['360p', '480p', '720p', '1080p'];
const FPS_ORDER: RecordingFps[] = [15, 24, 30];

export function ResolutionModal({
  isOpen,
  aspectId,
  cameraResId,
  videoResId,
  fps,
  clipDimensions,
  loadedClipCount = 0,
  disabled = false,
  onCameraResChange,
  onVideoResChange,
  onFpsChange,
  onLowerAllClips,
  onClose,
}: ResolutionModalProps) {
  if (!isOpen) return null;

  const activeCamPreset = CAMERA_RES_PRESETS[cameraResId];
  const activeVidPreset = VIDEO_RES_PRESETS[videoResId];
  const activeVidDims = activeVidPreset.dimensions[aspectId];

  const isHeavyClip = clipDimensions
    ? Math.max(clipDimensions.width, clipDimensions.height) > 1920
    : false;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าความละเอียดวีดีโอและกล้อง"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#141419] border border-[#282832] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#24242e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1e1e28] border border-[#2d2d3b] flex items-center justify-center text-[#f4f4f6] shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#f4f4f6] truncate">
              ความละเอียดวีดีโอ &amp; กล้อง
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white hover:bg-[#22222b] transition-colors shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Camera resolution */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-sm font-medium text-[#f4f4f6]">ความละเอียดกล้อง</label>
              <span className="font-mono text-xs tabular-nums text-[#9898a3]">
                {activeCamPreset.width}×{activeCamPreset.height} · {Math.min(fps, activeCamPreset.maxFps)}fps
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#0e0e12] border border-[#24242d]">
              {CAMERA_RES_ORDER.map((id) => {
                const active = cameraResId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onCameraResChange(id)}
                    className={`min-h-[38px] rounded-lg font-mono text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#2a2a36] text-white'
                        : 'text-[#9898a3] hover:text-white'
                    }`}
                  >
                    {CAMERA_RES_PRESETS[id].label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#9898a3]">{activeCamPreset.hint}</p>
          </div>

          {/* Recording output video resolution */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-sm font-medium text-[#f4f4f6]">ความละเอียดบันทึกวีดีโอ</label>
              <span className="font-mono text-xs tabular-nums text-[#9898a3]">
                {activeVidDims.width}×{activeVidDims.height} · {activeVidPreset.bitrateLabel}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-[#0e0e12] border border-[#24242d]">
              {VIDEO_RES_ORDER.map((id) => {
                const active = videoResId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onVideoResChange(id)}
                    className={`min-h-[38px] rounded-lg font-mono text-[11px] font-medium transition-colors disabled:opacity-40 ${
                      active
                        ? 'bg-[#2a2a36] text-white'
                        : 'text-[#9898a3] hover:text-white'
                    }`}
                  >
                    {VIDEO_RES_PRESETS[id].label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#9898a3]">{activeVidPreset.hint}</p>
          </div>

          {/* Frame rate */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-sm font-medium text-[#f4f4f6]">อัตราเฟรม (FPS)</label>
              <span className="text-xs text-[#9898a3]">
                {fps === 15
                  ? 'ประหยัดเครื่องสุด (เหมาะเปิด 3–4 วีดีโอ)'
                  : fps === 24
                  ? 'ลื่นและเบาเครื่องกว่า'
                  : 'การเคลื่อนไหวนุ่มนวล'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0e0e12] border border-[#24242d]">
              {FPS_ORDER.map((val) => {
                const active = fps === val;
                return (
                  <button
                    key={val}
                    type="button"
                    disabled={disabled}
                    onClick={() => onFpsChange(val)}
                    className={`min-h-[38px] rounded-lg font-mono text-xs font-medium transition-colors disabled:opacity-40 ${
                      active
                        ? 'bg-[#2a2a36] text-white'
                        : 'text-[#9898a3] hover:text-white'
                    }`}
                  >
                    {val} fps
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick preset helper + native clip dimension info */}
          <div className="pt-2 border-t border-[#22222b] flex items-center justify-between gap-3">
            <div className="text-xs text-[#9898a3] min-w-0">
              {clipDimensions ? (
                <span className="font-mono tabular-nums">
                  คลิปหลัก {clipDimensions.width}×{clipDimensions.height}
                  {loadedClipCount > 1 ? ` · รวม ${loadedClipCount}/4 ไฟล์` : ''}
                </span>
              ) : loadedClipCount > 0 ? (
                <span>โหลดแล้ว {loadedClipCount}/4 วีดีโอ</span>
              ) : (
                <span>ยังไม่ได้โหลดคลิปวีดีโอ</span>
              )}
              {(isHeavyClip || loadedClipCount >= 2) && (
                <p className="text-[#fcd34d] text-[11px] mt-0.5">
                  {loadedClipCount >= 2
                    ? `เปิด ${loadedClipCount} วีดีโอพร้อมกัน แนะนำ 144p / 240p ที่ 15fps เพื่อลดการกระตุก`
                    : 'ไฟล์ต้นฉบับละเอียดสูงมาก แนะนำปรับเป็น VGA หรือต่ำกว่า'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onCameraResChange('360p');
                  onLowerAllClips?.('144p');
                  if (!disabled) {
                    onVideoResChange('144p');
                    onFpsChange(15);
                  }
                }}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#2a1f10] hover:bg-[#3a2a14] border border-[#5a421e] text-[#fde68a] text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                ต่ำสุด 144p
              </button>
              <button
                type="button"
                onClick={() => {
                  onCameraResChange('480p');
                  onLowerAllClips?.('vga');
                  if (!disabled) {
                    onVideoResChange('vga');
                    onFpsChange(15);
                  }
                }}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#1e1e28] hover:bg-[#2a2a36] border border-[#30303e] text-[#f4f4f6] text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                VGA
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
