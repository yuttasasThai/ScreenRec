export interface BranchRecord {
  id: string;
  name: string;
  slug: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: number;
  expiresAt: number;
  forcedExpired: boolean;
  note: string;
}

export type DurationPresetId = '1m' | '3m' | '6m' | '9m' | '1y' | 'manual' | 'custom';

export interface DurationPreset {
  id: DurationPresetId;
  label: string;
  days: number;
}

export const DURATION_PRESETS: DurationPreset[] = [
  { id: '1m', label: '1 เดือน', days: 30 },
  { id: '3m', label: '3 เดือน', days: 90 },
  { id: '6m', label: '6 เดือน', days: 180 },
  { id: '9m', label: '9 เดือน', days: 270 },
  { id: '1y', label: '1 ปี', days: 365 },
  { id: 'manual', label: 'แอดมินกดเอง', days: 0 },
  { id: 'custom', label: 'กำหนดเอง', days: 0 },
];

export const DAY_MS = 24 * 60 * 60 * 1000;
export const SOON_EXPIRING_MS = 7 * DAY_MS;
// Safely under Firestore rule max (4102444800000 = 2100-01-01 UTC)
export const MANUAL_EXPIRY_MS = 4070908800000;

export function isManualNoExpiry(expiresAt: number): boolean {
  return expiresAt >= MANUAL_EXPIRY_MS - DAY_MS;
}

export function addDaysToExpiry(baseMs: number, days: number, nowMs = Date.now()): number {
  if (isManualNoExpiry(baseMs) && days > 0) {
    return nowMs + days * DAY_MS;
  }
  const start = days > 0 ? Math.max(baseMs, nowMs) : isManualNoExpiry(baseMs) ? nowMs : baseMs;
  return start + days * DAY_MS;
}

export function isBranchExpired(branch: BranchRecord, nowMs = Date.now()): boolean {
  return branch.forcedExpired || branch.expiresAt <= nowMs;
}

export function isBranchExpiringSoon(branch: BranchRecord, nowMs = Date.now()): boolean {
  if (isBranchExpired(branch, nowMs) || isManualNoExpiry(branch.expiresAt)) return false;
  return branch.expiresAt - nowMs <= SOON_EXPIRING_MS;
}

export function buildBranchUrl(slug: string): string {
  if (typeof window === 'undefined') return `?branch=${encodeURIComponent(slug)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('branch', slug);
  return url.toString();
}

export function formatThaiDateTime(ts: number): string {
  if (isManualNoExpiry(ts)) return 'แอดมินกดหมดอายุเอง';
  try {
    return new Intl.DateTimeFormat('th-TH', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function toDateTimeLocalValue(ts: number): string {
  const safeTs = isManualNoExpiry(ts) ? Date.now() + 30 * DAY_MS : ts;
  const d = new Date(safeTs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export function formatRemainingTH(expiresAt: number, forcedExpired: boolean, nowMs = Date.now()): string {
  if (forcedExpired) return 'ปิดใช้งานทันที';
  if (isManualNoExpiry(expiresAt)) return 'แอดมินปิดเอง';
  const diff = expiresAt - nowMs;
  if (diff <= 0) return 'หมดอายุแล้ว';

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days >= 1) {
    return `${days} วัน ${hours} ชม.`;
  }
  if (hours >= 1) {
    return `${hours} ชม. ${minutes} นาที`;
  }
  if (minutes >= 1) {
    return `${minutes} นาที ${seconds} วิ`;
  }
  return `${seconds} วินาที`;
}
