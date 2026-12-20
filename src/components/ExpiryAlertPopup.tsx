import { AlertTriangle, CalendarPlus, ShieldCheck, X } from 'lucide-react';
import { formatThaiDateTime, type BranchRecord } from '../types/branch';

interface ExpiryAlertPopupProps {
  expiredBranches: BranchRecord[];
  onRenewMonth: (id: string) => void;
  onOpenAdmin: () => void;
  onDismiss: () => void;
}

export function ExpiryAlertPopup({
  expiredBranches,
  onRenewMonth,
  onOpenAdmin,
  onDismiss,
}: ExpiryAlertPopupProps) {
  if (expiredBranches.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label="แจ้งเตือนลิงก์สาขาหมดอายุ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="w-full max-w-md bg-[#181214] border border-[#5c2529] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#3a1b1e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2f1518] border border-[#61272c] flex items-center justify-center text-[#f87171]">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#fecaca]">
                ลิงก์สาขาหมดอายุ ({expiredBranches.length})
              </h2>
              <p className="text-xs text-[#d6a3a6]">กรุณาต่ออายุหากต้องการให้สาขาใช้งานต่อ</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#d6a3a6] hover:text-white hover:bg-white/10"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-64 overflow-y-auto space-y-2">
          {expiredBranches.map((branch) => (
            <div
              key={branch.id}
              className="p-3 rounded-xl bg-[#110d0f] border border-[#3a1f22] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{branch.name}</p>
                <p className="text-xs text-[#b89a9d] truncate">
                  User: <span className="font-mono">{branch.username}</span> ·{' '}
                  {branch.forcedExpired ? 'ปิดใช้งานทันที' : `หมดอายุ ${formatThaiDateTime(branch.expiresAt)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRenewMonth(branch.id)}
                className="min-h-[34px] px-2.5 flex items-center gap-1 rounded-lg bg-[#271b1d] hover:bg-[#362326] border border-[#5c2c31] text-[#fecaca] text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>+1 เดือน</span>
              </button>
            </div>
          ))}
        </div>

        <div className="px-4 py-3.5 border-t border-[#3a1b1e] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[38px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs sm:text-sm font-medium text-[#e4e4ea] transition-colors"
          >
            รับทราบ
          </button>
          <button
            type="button"
            onClick={() => {
              onDismiss();
              onOpenAdmin();
            }}
            className="min-h-[38px] px-4 flex items-center gap-1.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>เปิดหน้า Admin</span>
          </button>
        </div>
      </div>
    </div>
  );
}
