import { Download, Trash2, X } from 'lucide-react';
import type { RecordedTake } from '../types/studio';
import { formatFileSize, formatTime, triggerDownload } from '../utils/media';

interface PreviewModalProps {
  take: RecordedTake | null;
  takes: RecordedTake[];
  onSelectTake: (take: RecordedTake) => void;
  onDeleteTake: (id: string) => void;
  onClose: () => void;
}

export function PreviewModal({
  take,
  takes,
  onSelectTake,
  onDeleteTake,
  onClose,
}: PreviewModalProps) {
  if (!take) return null;

  const formatExt = take.mimeType.toLowerCase().includes('mp4') ? 'MP4' : 'WebM';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างวีดีโอที่บันทึก"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92dvh] bg-[#141419] border border-[#282832] rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-[#24242e] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[#f4f4f6] truncate">
              วีดีโอที่บันทึกเสร็จแล้ว
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9898a3] mt-0.5 font-mono tabular-nums">
              <span>{formatTime(take.durationSec)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSize(take.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {take.width}×{take.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatExt}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#a0a0ac] hover:text-white hover:bg-[#22222b] transition-colors shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Preview */}
        <div className="flex-1 min-h-0 bg-[#09090b] flex items-center justify-center p-2 sm:p-4 overflow-hidden">
          <video
            key={take.id}
            src={take.url}
            controls
            playsInline
            autoPlay
            className="max-w-full max-h-[54dvh] rounded-lg bg-black"
          />
        </div>

        {/* Session takes switcher if more than 1 take */}
        {takes.length > 1 && (
          <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[#22222a] bg-[#111116] overflow-x-auto">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8a8a96] whitespace-nowrap mr-1">
                คลิปในรอบนี้
              </span>
              {takes.map((item, idx) => {
                const selected = item.id === take.id;
                const labelNum = takes.length - idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTake(item)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      selected
                        ? 'bg-[#2a2a35] text-white'
                        : 'bg-[#1a1a22] text-[#9898a3] hover:text-white'
                    }`}
                  >
                    #{labelNum} · {formatTime(item.durationSec)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-[#24242e] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onDeleteTake(take.id)}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-[#f87171] hover:text-[#fca5a5] hover:bg-[#2a1719] flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>ลบคลิปนี้</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#1e1e26] hover:bg-[#282832] text-[#f4f4f6] text-sm font-medium transition-colors whitespace-nowrap"
            >
              บันทึกต่อ
            </button>
            <button
              type="button"
              onClick={() => triggerDownload(take.url, take.filename)}
              className="min-h-[44px] px-5 sm:px-6 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลดวีดีโอ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
