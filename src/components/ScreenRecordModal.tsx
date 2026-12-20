import { CircleDot, MonitorSmartphone, Play, X } from 'lucide-react';

interface ScreenRecordModalProps {
  isOpen: boolean;
  onStartCountdownPlay: () => void;
  onRecordInApp: () => void;
  onClose: () => void;
}

export function ScreenRecordModal({
  isOpen,
  onStartCountdownPlay,
  onRecordInApp,
  onClose,
}: ScreenRecordModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="โหมดบันทึกหน้าจอโทรศัพท์"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#141419] border border-[#282832] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#24242e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1e1e28] border border-[#2d2d3b] flex items-center justify-center text-[#f4f4f6] shrink-0">
              <MonitorSmartphone className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#f4f4f6] truncate">
              บันทึกหน้าจอโทรศัพท์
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

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-[#b8b8c4] leading-relaxed">
            เบราว์เซอร์บนมือถือยังไม่อนุญาตให้เว็บไซต์สั่งอัดหน้าจอเครื่องทั้งหมดโดยตรง
            สามารถใช้คู่กับปุ่ม <span className="text-[#f4f4f6] font-medium">บันทึกหน้าจอ</span>{' '}
            ของโทรศัพท์ได้เลยครับ
          </p>

          <ol className="space-y-2 text-xs text-[#a4a4b2] bg-[#101014] border border-[#22222b] rounded-xl p-3.5 list-decimal list-inside leading-relaxed">
            <li>ปัดแถบควบคุมมือถือลงแล้วกดเริ่ม <span className="text-[#e4e4ea]">บันทึกหน้าจอ (Screen Record)</span></li>
            <li>กดปุ่มด้านล่างเพื่อให้เว็บซ่อนปุ่มต่างๆ แล้วเริ่มเล่นวีดีโออัตโนมัติ (จำกัดไม่เกิน 90 วินาที พร้อมเวลานับถอยหลัง)</li>
          </ol>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onStartCountdownPlay}
              className="min-h-[46px] w-full px-4 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>เล่นเต็มจอ + นับถอยหลัง 3 วิ</span>
            </button>

            <button
              type="button"
              onClick={onRecordInApp}
              className="min-h-[44px] w-full px-4 rounded-xl bg-[#1e1e27] hover:bg-[#282834] border border-[#2e2e3b] text-[#f4f4f6] text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <CircleDot className="w-4 h-4 text-[#ef4444]" />
              <span>บันทึกเฉพาะเฟรมในแอปแทน (ไม่ต้องใช้อัดจอเครื่อง)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
