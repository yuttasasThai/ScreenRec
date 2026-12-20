import { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { verifyAdminPasscode } from '../utils/crypto';

interface AdminAuthModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function AdminAuthModal({ isOpen, onSuccess, onClose }: AdminAuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPasscode('');
      setError(null);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('กรุณากรอกรหัสผ่าน');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAdminPasscode(passcode);
      if (ok) {
        setPasscode('');
        onSuccess();
      } else {
        setError('รหัสผ่านไม่ถูกต้อง');
        setPasscode('');
        inputRef.current?.focus();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="เข้าสู่ระบบผู้ดูแล"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-[#141419] border border-[#282832] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#24242e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1e1e28] border border-[#2f2f3d] flex items-center justify-center text-[#ef4444]">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#f4f4f6]">เข้าสู่ระบบผู้ดูแล</h2>
              <p className="text-[11px] text-[#8e8e9c]">สำหรับผู้ดูแลระบบเท่านั้น</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white hover:bg-[#22222b]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" autoComplete="off">
          <div className="space-y-2">
            <label htmlFor="admin-passcode-input" className="block text-sm font-medium text-[#e4e4ea]">
              รหัสผ่านผู้ดูแลระบบ
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6d6d7a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                id="admin-passcode-input"
                name="admin-access-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                spellCheck={false}
                placeholder=""
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0c0c10] border border-[#2c2c38] text-white text-base tracking-[0.28em] focus:border-[#ef4444] outline-none"
              />
            </div>
            {error && (
              <p className="text-xs text-[#f87171]" role="alert">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={checking}
            className="w-full min-h-[44px] rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {checking ? 'กำลังตรวจสอบ...' : 'เข้าสู่หน้าจัดการ'}
          </button>
        </form>
      </div>
    </div>
  );
}
