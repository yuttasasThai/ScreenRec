import { useEffect, useState } from 'react';
import { AlertCircle, Check, Clock, Copy, Lock, LogIn, Phone, User } from 'lucide-react';
import {
  formatThaiDateTime,
  isBranchExpired,
  isManualNoExpiry,
  type BranchRecord,
} from '../types/branch';
import { verifyBranchPassword } from '../utils/crypto';
import { APP_CREDIT, APP_VERSION } from '../version';

interface BranchAccessGateProps {
  slug: string;
  branch: BranchRecord | null;
  loading?: boolean;
  isAuthenticated: boolean;
  onAuthenticated: () => void;
}

export function BranchAccessGate({
  slug,
  branch,
  loading = false,
  isAuthenticated,
  onAuthenticated,
}: BranchAccessGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!copiedPhone) return;
    const t = window.setTimeout(() => setCopiedPhone(false), 1800);
    return () => window.clearTimeout(t);
  }, [copiedPhone]);

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0c0c0e] flex items-center justify-center p-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#2c2c38] border-t-[#ef4444] animate-spin" />
          <p className="text-sm text-[#9898a3]">กำลังตรวจสอบสถานะลิงก์สาขา...</p>
        </div>
      </div>
    );
  }

  if (!branch) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0c0c0e] flex items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-2xl bg-[#141419] border border-[#282832] p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#241618] border border-[#4e2226] flex items-center justify-center text-[#f87171]">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-white">ไม่พบลิงก์สาขา</h1>
            <p className="text-sm text-[#9898a3]">
              ลิงก์ <span className="font-mono text-[#d4d4dc]">{slug}</span> ไม่พบในระบบหรือถูกลบออกแล้ว
            </p>
          </div>
          <p className="text-xs text-[#6d6d7a] pt-2 border-t border-[#22222b]">{APP_CREDIT}</p>
        </div>
      </div>
    );
  }

  const expired = isBranchExpired(branch, nowMs);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText('0992256601');
      setCopiedPhone(true);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = '0992256601';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopiedPhone(true);
    }
  };

  if (expired) {
    return (
      <div
        className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-sm flex items-center justify-center p-5"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="branch-expired-title"
      >
        <div className="w-full max-w-sm rounded-2xl bg-[#181214] border border-[#6e2a30] p-6 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#2e1417] border border-[#732d33] flex items-center justify-center text-[#f87171]">
            <Clock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 id="branch-expired-title" className="text-xl font-bold text-[#fecaca]">
              ลิงก์สาขาหมดอายุแล้ว
            </h1>
            <p className="text-sm text-[#e4d2d4] font-medium">{branch.name}</p>
            <p className="text-xs text-[#b89a9d]">
              {branch.forcedExpired
                ? 'แอดมินได้สั่งปิดใช้งานลิงก์นี้แล้ว'
                : `หมดอายุเมื่อ ${formatThaiDateTime(branch.expiresAt)}`}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#241417] border border-[#5c2529] space-y-1.5">
            <p className="text-sm font-semibold text-white leading-relaxed">
              ต้องการใช้งาน ติดต่อ แอดมิน
            </p>
            <p className="text-base font-bold text-[#fca5a5] leading-snug">
              ช่างหน่อยชุมแพ 0992256601
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <a
              href="tel:0992256601"
              className="flex-1 min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold transition-colors"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>โทร 0992256601</span>
            </a>
            <button
              type="button"
              onClick={handleCopyPhone}
              className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#261a1d] hover:bg-[#332226] border border-[#4a262b] text-[#f4dadc] text-xs font-medium transition-colors whitespace-nowrap"
              title="คัดลอกเบอร์ติดต่อ"
            >
              {copiedPhone ? (
                <>
                  <Check className="w-4 h-4 text-[#86efac]" />
                  <span>คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>คัดลอก</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[11px] text-[#7c6a6c] pt-2 border-t border-[#3a1b1e]">{APP_VERSION}</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('กรุณากรอก User และรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (!branch.passwordHash || !branch.passwordSalt) {
      setError('สาขานี้ยังไม่ได้ตั้งรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบ');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const userMatch = username.trim() === branch.username;
      const passMatch = await verifyBranchPassword(password, branch.passwordHash, branch.passwordSalt);
      if (userMatch && passMatch) {
        setPassword('');
        onAuthenticated();
      } else {
        setError('User หรือรหัสผ่านไม่ถูกต้อง');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0c0c0e] flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-2xl bg-[#141419] border border-[#282832] overflow-hidden shadow-2xl">
        <div className="px-6 pt-6 pb-4 text-center border-b border-[#22222b]">
          <div className="inline-flex items-baseline gap-1 mb-1">
            <span className="font-display text-2xl font-bold text-white">views rec</span>
            <span className="font-display text-2xl font-bold text-[#ef4444]">.</span>
          </div>
          <p className="text-xs font-mono text-[#7c7c8a] mb-2">{APP_VERSION}</p>
          <h1 className="text-base font-semibold text-[#f4f4f6]">{branch.name}</h1>
          <p className="text-xs text-[#9898a3] mt-0.5">
            {isManualNoExpiry(branch.expiresAt)
              ? 'เปิดใช้งานจนกว่าแอดมินจะปิด'
              : `ใช้งานได้ถึง ${formatThaiDateTime(branch.expiresAt)}`}
          </p>
        </div>

        <form onSubmit={handleLogin} className="p-6 space-y-4" autoComplete="off">
          <div className="space-y-1.5">
            <label htmlFor="branch-user" className="block text-xs font-medium text-[#d4d4dc]">
              User สาขา
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#6d6d7a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="branch-user"
                type="text"
                autoComplete="off"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0c0c10] border border-[#2c2c38] text-white text-sm focus:border-[#ef4444] outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="branch-pass" className="block text-xs font-medium text-[#d4d4dc]">
              รหัสผ่าน
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6d6d7a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="branch-pass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0c0c10] border border-[#2c2c38] text-white text-sm focus:border-[#ef4444] outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#f87171]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{checking ? 'กำลังตรวจสอบ...' : 'เข้าใช้งานสาขา'}</span>
          </button>

          <p className="text-[11px] text-center text-[#6d6d7a] pt-1">{APP_CREDIT}</p>
        </form>
      </div>
    </div>
  );
}
