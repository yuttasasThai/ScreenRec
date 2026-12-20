import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#1c1c24] hover:bg-[#272732] border border-[#2f2f3d] text-[#f4f4f6] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        title="เพิ่มทางลัดลงหน้าจอมือถือ"
        aria-label="ติดตั้งแอปลงหน้าจอ"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
        <span className="hidden md:inline">ติดตั้งแอป</span>
      </button>
    );
  }

  if (!isIOS) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#1c1c24] hover:bg-[#272732] border border-[#2f2f3d] text-[#f4f4f6] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        title="วิธีเพิ่มทางลัดบน iPhone / iPad"
        aria-label="ติดตั้งแอปลงหน้าจอ"
      >
        <Share className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
        <span className="hidden md:inline">ติดตั้งแอป</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="วิธีติดตั้งแอปลงหน้าจอมือถือ"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#141419] border border-[#282832] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-semibold text-[#f4f4f6]">
                สร้างทางลัดบนหน้าจอ iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white hover:bg-[#22222b]"
                aria-label="ปิด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0e0e12] border border-[#24242d] mb-4">
              <img
                src="/apple-touch-icon.png"
                alt="views rec. icon"
                className="w-12 h-12 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display font-semibold text-sm text-white">views rec.</p>
                <p className="text-xs text-[#9898a3]">เปิดแบบเต็มจอเหมือนแอปจริง</p>
              </div>
            </div>
            <ol className="space-y-2 text-sm text-[#d4d4dc] list-decimal list-inside">
              <li>แตะปุ่ม <strong className="text-white">แชร์ (Share)</strong> ด้านล่าง Safari</li>
              <li>เลื่อนลงแล้วเลือก <strong className="text-white">เพิ่มไปยังหน้าจอโฮม</strong></li>
              <li>กด <strong className="text-white">เพิ่ม (Add)</strong> ที่มุมขวาบน</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-sm font-semibold transition-colors"
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}
    </>
  );
}
