import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  FileDiff,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Package,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DAY_MS,
  DURATION_PRESETS,
  MANUAL_EXPIRY_MS,
  buildBranchUrl,
  formatRemainingTH,
  formatThaiDateTime,
  isBranchExpired,
  isBranchExpiringSoon,
  toDateTimeLocalValue,
  type BranchRecord,
  type DurationPresetId,
} from '../types/branch';
import {
  exportBranchesBackupJson,
  exportBranchesToExcel,
  importBranchesFromFile,
} from '../utils/branchExcel';
import { generateBranchSlug, generateStrongPassword } from '../utils/crypto';
import { APP_VERSION } from '../version';
import type { CreateBranchInput } from '../hooks/useBranchStore';

interface AdminPanelProps {
  isOpen: boolean;
  branches: BranchRecord[];
  isCloudAdmin: boolean;
  adminEmail: string | null;
  cloudLoading: boolean;
  cloudError: string | null;
  legacyLocalCount: number;
  onConnectGoogle: () => Promise<{ ok: boolean; error?: string }>;
  onConnectGoogleRedirect?: () => Promise<{ ok: boolean; error?: string }>;
  onDisconnectGoogle: () => Promise<void>;
  onMigrateLegacy: () => Promise<number>;
  onCreateBranch: (input: CreateBranchInput) => Promise<BranchRecord>;
  onToggleInstantExpire: (id: string) => Promise<void>;
  onAdjustExpiryDays: (id: string, deltaDays: number) => Promise<void>;
  onSetCustomExpiry: (id: string, expiresAt: number) => Promise<void>;
  onResetPassword: (id: string, newPassword: string) => Promise<void>;
  onDeleteBranch: (id: string) => Promise<void>;
  onReplaceBranches: (next: BranchRecord[]) => Promise<void>;
  onLogout: () => void;
  onClose: () => void;
}

type FilterMode = 'all' | 'active' | 'soon' | 'expired';

interface CreatedCredentials {
  branchName: string;
  url: string;
  username: string;
  password: string;
  expiresAt: number;
}

interface ReleaseAssetInfo {
  filename: string;
  url: string;
  sizeKb: number;
  fileCount?: number;
}

interface LatestReleaseMeta {
  version: string;
  prevVersion: string;
  builtAt: string;
  htmlCount: number;
  full: ReleaseAssetInfo;
  patchZip: ReleaseAssetInfo;
  patchDiff: ReleaseAssetInfo;
  manifest: { filename: string; url: string };
  changedFiles: string[];
}

function getDurationIcon(id: DurationPresetId) {
  switch (id) {
    case '1m':
      return Calendar;
    case '3m':
      return CalendarDays;
    case '6m':
      return CalendarRange;
    case '9m':
      return CalendarClock;
    case '1y':
      return CalendarCheck;
    case 'manual':
      return Power;
    default:
      return SlidersHorizontal;
  }
}

export function AdminPanel({
  isOpen,
  branches,
  isCloudAdmin,
  adminEmail,
  cloudLoading,
  cloudError,
  legacyLocalCount,
  onConnectGoogle,
  onConnectGoogleRedirect,
  onDisconnectGoogle,
  onMigrateLegacy,
  onCreateBranch,
  onToggleInstantExpire,
  onAdjustExpiryDays,
  onSetCustomExpiry,
  onResetPassword,
  onDeleteBranch,
  onReplaceBranches,
  onLogout,
  onClose,
}: AdminPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showCreateForm, setShowCreateForm] = useState(branches.length === 0);

  // Create form fields
  const [name, setName] = useState('');
  const [slug, setSlug] = useState(() => generateBranchSlug());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateStrongPassword(8));
  const [note, setNote] = useState('');
  const [durationPreset, setDurationPreset] = useState<DurationPresetId>('1m');
  const [customDate, setCustomDate] = useState(() =>
    toDateTimeLocalValue(Date.now() + 30 * DAY_MS)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // One-time credentials card shown after creating or resetting a branch password
  const [createdCreds, setCreatedCreds] = useState<CreatedCredentials | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Table search, filter & inline editing
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingExpiryId, setEditingExpiryId] = useState<string | null>(null);
  const [editingExpiryValue, setEditingExpiryValue] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [localAuthError, setLocalAuthError] = useState<string | null>(null);
  const [releaseMeta, setReleaseMeta] = useState<LatestReleaseMeta | null>(null);
  const [releaseLoadError, setReleaseLoadError] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [releaseDownloadError, setReleaseDownloadError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadReleaseFile = async (
    url: string,
    filename: string,
    kind: 'zip' | 'text'
  ) => {
    if (downloadingFile) return;
    setDownloadingFile(filename);
    setReleaseDownloadError(null);
    try {
      const separator = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${separator}t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: kind === 'zip' ? 'application/zip, application/octet-stream' : 'text/plain' },
      });
      if (!res.ok) {
        throw new Error(`ไม่พบไฟล์ (${res.status})`);
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        throw new Error('เซิร์ฟเวอร์ส่งหน้า HTML กลับมาแทนไฟล์แพ็กเกจ กรุณารีเฟรชหน้าแล้วลองใหม่');
      }
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength === 0) {
        throw new Error('ไฟล์มีขนาดว่างเปล่า');
      }
      if (kind === 'zip') {
        const bytes = new Uint8Array(buffer);
        // Valid ZIP archives must start with "PK" (0x50, 0x4B)
        if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
          throw new Error('ไฟล์ที่ได้รับไม่ใช่ไฟล์ ZIP ที่ถูกต้อง (ป้องกันการบันทึกเป็น .html)');
        }
      }
      const mimeType =
        kind === 'zip' ? 'application/zip' : 'text/plain;charset=utf-8';
      const blob = new Blob([buffer], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      setStatusNotice(`ดาวน์โหลด ${filename} เรียบร้อยแล้ว`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'ไม่สามารถดาวน์โหลดไฟล์ได้ กรุณาลองใหม่อีกครั้ง';
      setReleaseDownloadError(msg);
    } finally {
      setDownloadingFile(null);
    }
  };

  // Load latest release package metadata when Admin panel opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setReleaseLoadError(false);
    fetch(`/releases/latest.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('missing');
        return res.json() as Promise<LatestReleaseMeta>;
      })
      .then((data) => {
        if (!cancelled) setReleaseMeta(data);
      })
      .catch(() => {
        if (!cancelled) setReleaseLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Live 1-second countdown ONLY while Admin panel is open
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!copiedKey) return;
    const t = window.setTimeout(() => setCopiedKey(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedKey]);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  const counts = useMemo(() => {
    let active = 0;
    let soon = 0;
    let expired = 0;
    for (const b of branches) {
      if (isBranchExpired(b, nowMs)) expired += 1;
      else if (isBranchExpiringSoon(b, nowMs)) {
        active += 1;
        soon += 1;
      } else active += 1;
    }
    return { total: branches.length, active, soon, expired };
  }, [branches, nowMs]);

  const filteredBranches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return branches.filter((b) => {
      const exp = isBranchExpired(b, nowMs);
      const soon = isBranchExpiringSoon(b, nowMs);
      if (filter === 'active' && exp) return false;
      if (filter === 'soon' && !soon) return false;
      if (filter === 'expired' && !exp) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.username.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        (b.note || '').toLowerCase().includes(q)
      );
    });
  }, [branches, filter, nowMs, query]);

  if (!isOpen) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopiedKey(key);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('กรุณากรอกชื่อสาขา');
      return;
    }
    if (!username.trim()) {
      setFormError('กรุณากรอก User สำหรับเข้าใช้งานสาขา');
      return;
    }
    if (password.length < 4) {
      setFormError('รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร');
      return;
    }

    let expiresAt: number;
    if (durationPreset === 'manual') {
      expiresAt = MANUAL_EXPIRY_MS;
    } else if (durationPreset === 'custom') {
      const parsed = Date.parse(customDate);
      if (!Number.isFinite(parsed) || parsed <= Date.now()) {
        setFormError('กรุณาเลือกวันและเวลาหมดอายุที่อยู่ในอนาคต');
        return;
      }
      expiresAt = parsed;
    } else {
      const preset = DURATION_PRESETS.find((p) => p.id === durationPreset);
      expiresAt = Date.now() + (preset?.days ?? 30) * DAY_MS;
    }

    setSaving(true);
    try {
      const created = await onCreateBranch({
        name: name.trim(),
        slug: slug.trim(),
        username: username.trim(),
        password,
        expiresAt,
        note: note.trim(),
      });

      setCreatedCreds({
        branchName: created.name,
        url: buildBranchUrl(created.slug),
        username: created.username,
        password,
        expiresAt: created.expiresAt,
      });

      // Reset for next branch
      setName('');
      setSlug(generateBranchSlug());
      setUsername('');
      setPassword(generateStrongPassword(8));
      setNote('');
      setStatusNotice(`สร้างลิงก์สาขา "${created.name}" บน Firebase สำเร็จ`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกลิงก์สาขาลง Firebase ได้'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setLocalAuthError(null);
    setConnectingGoogle(true);
    try {
      const res = await onConnectGoogle();
      if (!res.ok && res.error) {
        setLocalAuthError(res.error);
      } else if (res.ok) {
        setStatusNotice('เชื่อมต่อ Firebase Real-time สำเร็จแล้ว');
      }
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleMigrateLegacy = async () => {
    setMigratingLegacy(true);
    try {
      const count = await onMigrateLegacy();
      if (count > 0) {
        setStatusNotice(`ย้ายข้อมูลเก่าขึ้น Firebase สำเร็จ ${count} สาขา`);
      }
    } catch {
      setStatusNotice('ย้ายข้อมูลเก่าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setMigratingLegacy(false);
    }
  };

  const runActionSafely = async (action: () => Promise<void>, fallbackMessage: string) => {
    try {
      await action();
    } catch {
      setStatusNotice(fallbackMessage);
    }
  };

  const handleToggleExpire = async (branch: BranchRecord) => {
    const currentlyExpired = isBranchExpired(branch, nowMs);
    try {
      await onToggleInstantExpire(branch.id);
      setStatusNotice(
        currentlyExpired
          ? `เปิดใช้งานลิงก์ "${branch.name}" อีกครั้งแล้ว`
          : `สั่งหมดอายุลิงก์ "${branch.name}" ทันทีแล้ว — ฝั่ง User จะเห็นข้อความติดต่อแอดมินทันที`
      );
    } catch {
      setStatusNotice('ไม่สามารถเปลี่ยนสถานะลิงก์บน Firebase ได้');
    }
  };

  const handleResetPass = async (branch: BranchRecord) => {
    const newPass = generateStrongPassword(8);
    try {
      await onResetPassword(branch.id, newPass);
      setCreatedCreds({
        branchName: branch.name,
        url: buildBranchUrl(branch.slug),
        username: branch.username,
        password: newPass,
        expiresAt: branch.expiresAt,
      });
      setStatusNotice(`รีเซ็ตรหัสผ่านสาขา "${branch.name}" แล้ว`);
    } catch {
      setStatusNotice('ไม่สามารถรีเซ็ตรหัสผ่านบน Firebase ได้');
    }
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isCloudAdmin) {
      setStatusNotice('กรุณาเชื่อมต่อบัญชี Google ผู้ดูแลระบบก่อนนำเข้าข้อมูล');
      return;
    }
    try {
      const res = await importBranchesFromFile(file, branches);
      await onReplaceBranches(res.imported);
      setStatusNotice(
        `นำเข้าขึ้น Firebase สำเร็จ: เพิ่มใหม่ ${res.addedCount} · อัปเดต ${res.updatedCount} สาขา`
      );
    } catch {
      setStatusNotice('ไม่สามารถอ่านไฟล์หรืออัปโหลดข้อมูลได้ กรุณาตรวจสอบรูปแบบ .csv หรือ .json');
    }
  };

  const credentialsBlock = createdCreds
    ? `สาขา: ${createdCreds.branchName}\nลิงก์ใช้งาน: ${createdCreds.url}\nUser: ${createdCreds.username}\nรหัสผ่าน: ${createdCreds.password}\nหมดอายุ: ${formatThaiDateTime(createdCreds.expiresAt)}`
    : '';

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="หน้าผู้ดูแลระบบจัดการลิงก์สาขา"
    >
      <div className="w-full max-w-6xl h-[94dvh] sm:h-[90dvh] bg-[#111116] border border-[#282832] rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        {/* Top bar */}
        <header className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-[#24242e] bg-[#14141a] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#241618] border border-[#522327] flex items-center justify-center text-[#ef4444] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white truncate">
                  จัดการลิงก์สาขา (Admin)
                </h2>
                <span className="font-mono text-[11px] text-[#8e8e9c]">{APP_VERSION}</span>
              </div>
              <p className="text-[11px] text-[#8e8e9c] hidden sm:block">
                สร้างลิงก์ · กำหนด/ต่ออายุวันหมดอายุแบบ Real-time · ส่งออก Excel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,.json"
              className="hidden"
              onChange={handleImportChange}
            />
            <button
              type="button"
              onClick={() => exportBranchesToExcel(branches, nowMs)}
              disabled={!isCloudAdmin}
              className="min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#18291f] hover:bg-[#1f3628] border border-[#2c523c] text-[#86efac] text-xs font-medium whitespace-nowrap disabled:opacity-40"
              title="ส่งออกตารางสำหรับเปิดใน Excel (.csv)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ส่งออก Excel</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={!isCloudAdmin}
              className="min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#1b1b24] hover:bg-[#252532] border border-[#2c2c38] text-[#e4e4ea] text-xs font-medium whitespace-nowrap disabled:opacity-40"
              title="นำเข้า Excel (.csv) หรือ JSON Backup"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">นำเข้า</span>
            </button>
            <button
              type="button"
              onClick={() => exportBranchesBackupJson(branches)}
              disabled={!isCloudAdmin}
              className="min-h-[34px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#1b1b24] hover:bg-[#252532] border border-[#2c2c38] text-[#d4d4dc] text-xs font-medium whitespace-nowrap disabled:opacity-40"
              title="สำรองข้อมูลทั้งหมดเป็น JSON"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">สำรอง</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg bg-[#1b1b24] hover:bg-[#2a1719] border border-[#2c2c38] text-[#d4d4dc] hover:text-[#fca5a5] text-xs font-medium whitespace-nowrap"
              title="ออกจากสิทธิ์ Admin"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ออก</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white hover:bg-[#22222b]"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Firebase Cloud Auth Gate / Status Bar */}
          {!isCloudAdmin ? (
            <div className="p-5 sm:p-6 rounded-2xl bg-[#161620] border border-[#2c2c3c] space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#241618] border border-[#522327] flex items-center justify-center text-[#f87171] shrink-0">
                  <CloudOff className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    เชื่อมต่อ Google เพื่อเปิดใช้งานฐานข้อมูล Firebase Real-time
                  </h3>
                  <p className="text-xs text-[#a1a1b0] leading-relaxed">
                    ข้อมูลลิงก์สาขาและการสั่งหมดอายุทันทีจะซิงก์ผ่าน Firebase Cloud Firestore
                    ข้ามทุกเครื่องแบบ Real-time กรุณาเข้าสู่ระบบด้วยบัญชี Google ผู้ดูแลระบบ (
                    <span className="font-mono text-[#e4e4ea]">yuttasas.54@gmail.com</span>)
                  </p>
                </div>
              </div>

              {(localAuthError || cloudError) && (
                <p
                  className="text-xs text-[#fca5a5] bg-[#2a1719] border border-[#522327] rounded-lg px-3 py-2"
                  role="alert"
                >
                  {localAuthError || cloudError}
                </p>
              )}

              <p className="text-[11px] text-[#8e8e9c] leading-relaxed">
                เมื่อเชื่อมต่อ Google สำเร็จ หน้านี้จะเปิด{' '}
                <strong className="text-[#e4e4ea]">ฟอร์มสร้างลิงก์สำหรับ User</strong>{' '}
                และตารางจัดการวันหมดอายุสาขาให้ใช้งานทันที
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  disabled={connectingGoogle}
                  className="min-h-[42px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  <Cloud className="w-4 h-4 shrink-0" />
                  <span>
                    {connectingGoogle ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Google (yuttasas.54@gmail.com)'}
                  </span>
                </button>

                {onConnectGoogleRedirect && (
                  <button
                    type="button"
                    onClick={async () => {
                      setConnectingGoogle(true);
                      setLocalAuthError(null);
                      const res = await onConnectGoogleRedirect();
                      if (!res.ok) {
                        setConnectingGoogle(false);
                        if (res.error) setLocalAuthError(res.error);
                      }
                    }}
                    disabled={connectingGoogle}
                    className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#1f1f2b] hover:bg-[#2a2a3a] border border-[#343446] text-[#e4e4ea] text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    <span>เข้าสู่ระบบแบบมือถือ (Redirect)</span>
                  </button>
                )}
              </div>

              {typeof window !== 'undefined' && window.location.hostname && (
                <div className="pt-3 border-t border-[#262634] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9898a3]">
                  <span className="break-all">
                    โดเมนเว็บนี้:{' '}
                    <span className="font-mono text-[#e4e4ea]">{window.location.hostname}</span>{' '}
                    (ต้องเพิ่มใน Firebase → Authentication → Settings → Authorized domains)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.hostname).catch(() => {});
                      setCopiedKey('auth-domain');
                    }}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#222230] hover:bg-[#2c2c3e] border border-[#343446] text-[#e4e4ea] text-[11px] font-medium whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'auth-domain' ? 'คัดลอกแล้ว' : 'คัดลอกโดเมน'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#131e19] border border-[#244435] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#86efac] min-w-0">
                <Cloud className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  เชื่อมต่อ Firebase Real-time แล้ว
                  {adminEmail ? ` · ${adminEmail}` : ''}
                  {cloudLoading ? ' (กำลังซิงก์...)' : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {legacyLocalCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMigrateLegacy}
                    disabled={migratingLegacy}
                    className="min-h-[28px] px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#2a2210] hover:bg-[#382d15] border border-[#614c1e] text-[#fcd34d] font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {migratingLegacy
                        ? 'กำลังย้าย...'
                        : `ย้ายข้อมูลเก่า (${legacyLocalCount} สาขา) ขึ้นคลาวด์`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDisconnectGoogle()}
                  className="min-h-[28px] px-2.5 rounded-lg bg-[#1b1b24] hover:bg-[#272734] border border-[#2e2e3d] text-[#d4d4dc] whitespace-nowrap"
                >
                  สลับบัญชี
                </button>
              </div>
            </div>
          )}

          {isCloudAdmin && cloudError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#2a1719] border border-[#522327] text-[#fecaca] text-xs"
            >
              {cloudError}
            </div>
          )}

          {/* Status notice */}
          {statusNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#16231c] border border-[#2c523c] text-[#86efac] text-xs sm:text-sm flex items-center justify-between gap-2">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="p-1 hover:bg-white/10 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* One-time credentials card */}
          {createdCreds && (
            <div className="p-4 rounded-xl bg-[#161a24] border border-[#2f3c5c] space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    ข้อมูลเข้าใช้งานพร้อมส่งให้สาขา: {createdCreds.branchName}
                  </h3>
                  <p className="text-[11px] text-[#9fb2dc]">
                    รหัสผ่านถูกเข้ารหัสก่อนบันทึก กรุณาคัดลอกเก็บไว้หรือส่งให้สาขาตอนนี้
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatedCreds(null)}
                  className="p-1 rounded-lg text-[#9898a3] hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#0d1016] border border-[#252f47] text-xs font-mono text-[#e4e4ea] whitespace-pre-wrap break-all">
                {credentialsBlock}
              </pre>
              <button
                type="button"
                onClick={() => copyText(credentialsBlock, 'creds')}
                className="min-h-[38px] px-4 inline-flex items-center gap-1.5 rounded-lg bg-[#f4f4f6] hover:bg-white text-[#0c0c0e] text-xs font-semibold transition-colors"
              >
                {copiedKey === 'creds' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>คัดลอกทั้งหมดแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอกลิงก์ + User + รหัสผ่าน</span>
                  </>
                )}
              </button>
            </div>
          )}

          {isCloudAdmin && (
            <>
              {/* KPI summary strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                {[
                  { label: 'สาขาทั้งหมด', value: counts.total, tone: 'text-white' },
                  { label: 'ใช้งานได้', value: counts.active, tone: 'text-[#86efac]' },
                  { label: 'ใกล้หมดอายุ (≤7 วัน)', value: counts.soon, tone: 'text-[#fcd34d]' },
                  { label: 'หมดอายุแล้ว', value: counts.expired, tone: 'text-[#f87171]' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3 sm:p-4 rounded-xl bg-[#16161d] border border-[#24242f]"
                  >
                    <p className="text-[11px] sm:text-xs text-[#9898a3]">{item.label}</p>
                    <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${item.tone}`}>
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Create new branch link section */}
              <section className="rounded-xl bg-[#15151c] border border-[#262632] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#1a1a23] transition-colors"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <Plus className="w-4 h-4 text-[#ef4444]" />
                <span>สร้างลิงก์สาขาใหม่</span>
              </span>
              <span className="text-xs text-[#9898a3]">{showCreateForm ? 'ซ่อน' : 'เปิดฟอร์ม'}</span>
            </button>

            {showCreateForm && (
              <form
                onSubmit={handleCreateSubmit}
                className="px-4 pb-4 pt-2 border-t border-[#22222d] space-y-4"
                autoComplete="off"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-[#d4d4dc]">ชื่อสาขา *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="เช่น สาขาชุมแพ"
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] text-sm text-white focus:border-[#ef4444] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#d4d4dc]">รหัสลิงก์ (Slug)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) =>
                          setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] font-mono text-xs text-white focus:border-[#ef4444] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setSlug(generateBranchSlug())}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#1d1d26] hover:bg-[#272733] border border-[#2f2f3d] text-[#d4d4dc]"
                        title="สุ่มรหัสลิงก์ใหม่"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#d4d4dc]">User เข้าใช้งาน *</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น branch01"
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] font-mono text-sm text-white focus:border-[#ef4444] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#d4d4dc]">รหัสผ่านสาขา *</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] font-mono text-sm text-white focus:border-[#ef4444] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setPassword(generateStrongPassword(8))}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#1d1d26] hover:bg-[#272733] border border-[#2f2f3d] text-[#d4d4dc]"
                        title="สุ่มรหัสผ่าน"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Duration icon selector */}
                <div className="space-y-2">
                  <label className="text-xs text-[#d4d4dc] block">กำหนดอายุลิงก์</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {DURATION_PRESETS.map((preset) => {
                      const Icon = getDurationIcon(preset.id);
                      const active = durationPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setDurationPreset(preset.id)}
                          className={`min-h-[54px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#2a1719] border-[#ef4444] text-white'
                              : 'bg-[#0e0e13] border-[#262632] text-[#9898a3] hover:text-white hover:border-[#3b3b4d]'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${active ? 'text-[#f87171]' : ''}`} />
                          <span className="whitespace-nowrap">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {durationPreset === 'manual' && (
                    <p className="text-[11px] text-[#fcd34d] pt-0.5">
                      โหมดแอดมินกดเอง: ลิงก์จะเปิดใช้งานได้จนกว่าแอดมินจะกดปุ่ม &ldquo;สั่งหมดอายุทันที&rdquo; ด้านล่าง
                    </p>
                  )}

                  {durationPreset === 'custom' && (
                    <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2">
                      <label className="text-xs text-[#9898a3] whitespace-nowrap">
                        เลือกวัน-เวลาหมดอายุ:
                      </label>
                      <input
                        type="datetime-local"
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        className="min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] text-sm text-white font-mono focus:border-[#ef4444] outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)"
                    className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#0d0d12] border border-[#2c2c38] text-sm text-white focus:border-[#ef4444] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
                  >
                    {saving ? 'กำลังสร้าง...' : 'สร้างลิงก์สาขา'}
                  </button>
                </div>

                {formError && (
                  <p className="text-xs text-[#f87171]" role="alert">
                    {formError}
                  </p>
                )}
              </form>
            )}
          </section>

          {/* Excel-style Branch Table */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#6d6d7a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหาชื่อสาขา / User / รหัสลิงก์..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-[#16161d] border border-[#262632] text-sm text-white focus:border-[#ef4444] outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#16161d] border border-[#262632] overflow-x-auto">
                {(
                  [
                    { id: 'all', label: `ทั้งหมด (${counts.total})` },
                    { id: 'active', label: `ใช้งานได้ (${counts.active})` },
                    { id: 'soon', label: `ใกล้หมด (${counts.soon})` },
                    { id: 'expired', label: `หมดอายุ (${counts.expired})` },
                  ] as { id: FilterMode; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[30px] px-2.5 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors ${
                      filter === tab.id ? 'bg-[#2a2a36] text-white' : 'text-[#9898a3] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile card list so Admin can tap "สั่งหมดอายุทันที" without scrolling sideways */}
            <div className="md:hidden space-y-2.5">
              {filteredBranches.length === 0 ? (
                <div className="rounded-xl border border-[#262632] bg-[#14141a] p-6 text-center text-xs text-[#8e8e9c]">
                  {branches.length === 0
                    ? 'ยังไม่มีลิงก์สาขา กด "สร้างลิงก์สาขาใหม่" ด้านบนเพื่อเริ่มต้น'
                    : 'ไม่พบสาขาที่ตรงกับคำค้นหา'}
                </div>
              ) : (
                filteredBranches.map((branch) => {
                  const expired = isBranchExpired(branch, nowMs);
                  const soon = isBranchExpiringSoon(branch, nowMs);
                  const url = buildBranchUrl(branch.slug);
                  return (
                    <div
                      key={branch.id}
                      className={`rounded-xl border p-3.5 space-y-3 ${
                        expired
                          ? 'bg-[#1a1214] border-[#5c2529]'
                          : 'bg-[#14141a] border-[#262632]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-white truncate">
                            {branch.name}
                          </div>
                          <div className="text-[11px] font-mono text-[#9898a3] truncate">
                            User: {branch.username} · ?branch={branch.slug}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            expired
                              ? 'text-[#f87171]'
                              : soon
                              ? 'text-[#fcd34d]'
                              : 'text-[#86efac]'
                          }`}
                        >
                          {expired ? 'หมดอายุ' : soon ? 'ใกล้หมดอายุ' : 'ใช้งานได้'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#b4b4c0] bg-[#0e0e13] rounded-lg px-3 py-2 border border-[#22222c]">
                        <span className="truncate">{formatThaiDateTime(branch.expiresAt)}</span>
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap ml-2 ${
                            expired
                              ? 'text-[#f87171]'
                              : soon
                              ? 'text-[#fcd34d]'
                              : 'text-[#86efac]'
                          }`}
                        >
                          {formatRemainingTH(branch.expiresAt, branch.forcedExpired, nowMs)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleExpire(branch)}
                        className={`w-full min-h-[40px] px-3 flex items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                          expired
                            ? 'bg-[#1a2b20] border-[#2f5e40] text-[#86efac] hover:bg-[#233b2c]'
                            : 'bg-[#ef4444] border-[#ef4444] text-white hover:bg-[#dc2626]'
                        }`}
                      >
                        <Ban className="w-4 h-4 shrink-0" />
                        <span>{expired ? 'เปิดใช้งานลิงก์อีกครั้ง' : 'สั่งหมดอายุทันที (แอดมินกดเอง)'}</span>
                      </button>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => copyText(url, `url-m-${branch.id}`)}
                          className="min-h-[32px] px-2.5 flex items-center gap-1 rounded-lg bg-[#1f1f2a] border border-[#2f2f3d] text-[#e4e4ea] text-[11px]"
                        >
                          {copiedKey === `url-m-${branch.id}` ? (
                            <Check className="w-3.5 h-3.5 text-[#86efac]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>คัดลอกลิงก์</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runActionSafely(
                              () => onAdjustExpiryDays(branch.id, 30),
                              'ไม่สามารถต่ออายุลิงก์บน Firebase ได้'
                            )
                          }
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#18291f] border border-[#2c523c] text-[#86efac] text-[11px]"
                        >
                          +1ด.
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runActionSafely(
                              () => onAdjustExpiryDays(branch.id, -30),
                              'ไม่สามารถปรับลดอายุลิงก์บน Firebase ได้'
                            )
                          }
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#21202b] border border-[#353345] text-[#d4d4dc] text-[11px]"
                        >
                          -1ด.
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetPass(branch)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#1d1d26] border border-[#2f2f3d] text-[#d4d4dc] text-[11px]"
                          title="สุ่มรีเซ็ตรหัสผ่านใหม่"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === branch.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              void runActionSafely(
                                () => onDeleteBranch(branch.id),
                                'ไม่สามารถลบสาขาบน Firebase ได้'
                              );
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-[#ef4444] text-white text-[11px] font-semibold"
                          >
                            ยืนยันลบ
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(branch.id)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-[#1d1d26] border border-[#2f2f3d] text-[#9898a3]"
                            title="ลบสาขานี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block rounded-xl border border-[#262632] bg-[#14141a] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-[#1a1a22] border-b border-[#262632] text-[11px] font-semibold text-[#b4b4c0]">
                    <th className="py-2.5 px-3 border-r border-[#24242f] w-10 text-center">#</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">ชื่อสาขา</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">User</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">ลิงก์สาขา</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">วันหมดอายุ</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">คงเหลือ (Live)</th>
                    <th className="py-2.5 px-3 border-r border-[#24242f]">สถานะ</th>
                    <th className="py-2.5 px-3">ต่ออายุ / ควบคุม Real-time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#22222c] text-xs">
                  {filteredBranches.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#8e8e9c]">
                        {branches.length === 0
                          ? 'ยังไม่มีลิงก์สาขา กด "สร้างลิงก์สาขาใหม่" ด้านบนเพื่อเริ่มต้น'
                          : 'ไม่พบสาขาที่ตรงกับคำค้นหา'}
                      </td>
                    </tr>
                  ) : (
                    filteredBranches.map((branch, idx) => {
                      const expired = isBranchExpired(branch, nowMs);
                      const soon = isBranchExpiringSoon(branch, nowMs);
                      const url = buildBranchUrl(branch.slug);
                      const isEditingThis = editingExpiryId === branch.id;

                      return (
                        <tr
                          key={branch.id}
                          className={`hover:bg-[#191922] transition-colors ${
                            expired ? 'bg-[#1a1214]/60' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 border-r border-[#22222c] text-center font-mono text-[#7c7c8a]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 border-r border-[#22222c]">
                            <div className="font-semibold text-white">{branch.name}</div>
                            {branch.note && (
                              <div className="text-[11px] text-[#8e8e9c] truncate max-w-[160px]">
                                {branch.note}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 border-r border-[#22222c] font-mono text-[#d4d4dc]">
                            {branch.username}
                          </td>
                          <td className="py-2.5 px-3 border-r border-[#22222c]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[#9fb2dc] truncate max-w-[130px]">
                                ?branch={branch.slug}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText(url, `url-${branch.id}`)}
                                className="p-1.5 rounded-md bg-[#1f1f2a] hover:bg-[#2a2a38] text-[#e4e4ea]"
                                title="คัดลอกลิงก์สาขา"
                              >
                                {copiedKey === `url-${branch.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-[#86efac]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-md bg-[#1f1f2a] hover:bg-[#2a2a38] text-[#e4e4ea]"
                                title="เปิดดูลิงก์สาขา"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 border-r border-[#22222c]">
                            {isEditingThis ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="datetime-local"
                                  value={editingExpiryValue}
                                  onChange={(e) => setEditingExpiryValue(e.target.value)}
                                  className="px-1.5 py-1 rounded bg-[#0c0c10] border border-[#3a3a4a] text-[11px] font-mono text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ts = Date.parse(editingExpiryValue);
                                    if (Number.isFinite(ts)) {
                                      void runActionSafely(
                                        () => onSetCustomExpiry(branch.id, ts),
                                        'ไม่สามารถแก้ไขอายุลิงก์บน Firebase ได้'
                                      );
                                    }
                                    setEditingExpiryId(null);
                                  }}
                                  className="p-1 rounded bg-[#1f3628] text-[#86efac]"
                                  title="บันทึก"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingExpiryId(null)}
                                  className="p-1 rounded bg-[#252530] text-[#9898a3]"
                                  title="ยกเลิก"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExpiryId(branch.id);
                                  setEditingExpiryValue(toDateTimeLocalValue(branch.expiresAt));
                                }}
                                className="font-mono text-[11px] text-[#e4e4ea] hover:text-white underline decoration-dotted decoration-[#555568]"
                                title="แตะเพื่อแก้ไขวันหมดอายุเอง"
                              >
                                {formatThaiDateTime(branch.expiresAt)}
                              </button>
                            )}
                          </td>
                          <td
                            className={`py-2.5 px-3 border-r border-[#22222c] font-mono tabular-nums whitespace-nowrap ${
                              expired
                                ? 'text-[#f87171]'
                                : soon
                                ? 'text-[#fcd34d]'
                                : 'text-[#86efac]'
                            }`}
                          >
                            {formatRemainingTH(branch.expiresAt, branch.forcedExpired, nowMs)}
                          </td>
                          <td className="py-2.5 px-3 border-r border-[#22222c] whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                expired
                                  ? 'text-[#f87171]'
                                  : soon
                                  ? 'text-[#fcd34d]'
                                  : 'text-[#86efac]'
                              }`}
                            >
                              {expired ? 'หมดอายุ' : soon ? 'ใกล้หมดอายุ' : 'ใช้งานได้'}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  void runActionSafely(
                                    () => onAdjustExpiryDays(branch.id, 30),
                                    'ไม่สามารถต่ออายุลิงก์บน Firebase ได้'
                                  )
                                }
                                className="min-h-[28px] px-2 rounded bg-[#18291f] hover:bg-[#1f3628] border border-[#2c523c] text-[#86efac] text-[11px] font-medium whitespace-nowrap"
                                title="ต่ออายุ +1 เดือน"
                              >
                                +1ด.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runActionSafely(
                                    () => onAdjustExpiryDays(branch.id, 90),
                                    'ไม่สามารถต่ออายุลิงก์บน Firebase ได้'
                                  )
                                }
                                className="min-h-[28px] px-2 rounded bg-[#18291f] hover:bg-[#1f3628] border border-[#2c523c] text-[#86efac] text-[11px] font-medium whitespace-nowrap"
                                title="ต่ออายุ +3 เดือน"
                              >
                                +3ด.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runActionSafely(
                                    () => onAdjustExpiryDays(branch.id, -7),
                                    'ไม่สามารถปรับลดอายุลิงก์บน Firebase ได้'
                                  )
                                }
                                className="min-h-[28px] px-2 rounded bg-[#21202b] hover:bg-[#2d2b3b] border border-[#353345] text-[#d4d4dc] text-[11px] font-medium whitespace-nowrap"
                                title="ลดอายุ -7 วัน"
                              >
                                -7ว.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runActionSafely(
                                    () => onAdjustExpiryDays(branch.id, -30),
                                    'ไม่สามารถปรับลดอายุลิงก์บน Firebase ได้'
                                  )
                                }
                                className="min-h-[28px] px-2 rounded bg-[#21202b] hover:bg-[#2d2b3b] border border-[#353345] text-[#d4d4dc] text-[11px] font-medium whitespace-nowrap"
                                title="ลดอายุ -1 เดือน"
                              >
                                -1ด.
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleExpire(branch)}
                                className={`min-h-[28px] px-2.5 flex items-center gap-1 rounded border text-[11px] font-semibold whitespace-nowrap ${
                                  expired
                                    ? 'bg-[#1a2b20] border-[#2f5e40] text-[#86efac] hover:bg-[#233b2c]'
                                    : 'bg-[#ef4444] border-[#ef4444] text-white hover:bg-[#dc2626]'
                                }`}
                                title={expired ? 'เปิดใช้งานอีกครั้ง' : 'กดให้หมดอายุทันทีแบบ Real-time'}
                              >
                                <Ban className="w-3 h-3" />
                                <span>{expired ? 'เปิดใช้งาน' : 'สั่งหมดอายุทันที'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetPass(branch)}
                                className="min-h-[28px] px-2 rounded bg-[#1d1d26] hover:bg-[#282836] border border-[#2f2f3d] text-[#d4d4dc] text-[11px] whitespace-nowrap"
                                title="สุ่มรีเซ็ตรหัสผ่านใหม่"
                              >
                                <KeyRound className="w-3 h-3 inline" />
                              </button>
                              {confirmDeleteId === branch.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void runActionSafely(
                                      () => onDeleteBranch(branch.id),
                                      'ไม่สามารถลบสาขาบน Firebase ได้'
                                    );
                                    setConfirmDeleteId(null);
                                  }}
                                  className="min-h-[28px] px-2 rounded bg-[#ef4444] text-white text-[11px] font-semibold whitespace-nowrap"
                                >
                                  ยืนยันลบ
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(branch.id)}
                                  className="min-h-[28px] px-2 rounded bg-[#1d1d26] hover:bg-[#2e1619] border border-[#2f2f3d] text-[#9898a3] hover:text-[#fca5a5]"
                                  title="ลบสาขานี้"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#7c7c8a]">
              ข้อมูลลิงก์สาขาซิงก์แบบ Real-time ข้ามทุกเครื่องผ่าน{' '}
              <strong className="text-[#a1a1aa]">Firebase Cloud Firestore</strong> — สามารถกด{' '}
              <strong className="text-[#a1a1aa]">ส่งออก Excel</strong> หรือ{' '}
              <strong className="text-[#a1a1aa]">สำรอง</strong> เพื่อเก็บรายงานได้ตลอดเวลา
            </p>
          </section>
            </>
          )}

          {/* Admin-only Full & Patch Package Downloads (for Vercel / GitHub) */}
          <section className="rounded-xl bg-[#15151d] border border-[#2a2a38] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1e1e2c] border border-[#323247] flex items-center justify-center text-[#9fb2dc] shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    ดาวน์โหลดไฟล์อัปโหลดสำหรับ Vercel / GitHub
                  </h3>
                  <p className="text-[11px] text-[#9898a3]">
                    เวอร์ชันปัจจุบัน{' '}
                    <span className="font-mono text-[#e4e4ea]">
                      {releaseMeta?.version ?? APP_VERSION}
                    </span>
                    {releaseMeta
                      ? ` · มีไฟล์ .html เดียว (${releaseMeta.htmlCount} ไฟล์) · เปลี่ยนจาก ${releaseMeta.prevVersion} จำนวน ${releaseMeta.changedFiles.length} ไฟล์`
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            {releaseMeta ? (
              <>
                {releaseDownloadError && (
                  <div className="px-3 py-2 rounded-lg bg-[#2a1719] border border-[#522327] text-[#fecaca] text-xs">
                    {releaseDownloadError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    disabled={downloadingFile !== null}
                    onClick={() =>
                      handleDownloadReleaseFile(
                        releaseMeta.full.url,
                        releaseMeta.full.filename,
                        'zip'
                      )
                    }
                    className="min-h-[58px] px-3.5 py-2.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-60 text-white flex items-center gap-2.5 transition-colors text-left"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {downloadingFile === releaseMeta.full.filename
                          ? 'กำลังดาวน์โหลด...'
                          : 'ไฟล์เต็ม (Full ZIP)'}
                      </div>
                      <div className="text-[10px] text-white/85 font-mono truncate">
                        {releaseMeta.full.fileCount ?? 0} ไฟล์ · {releaseMeta.full.sizeKb} KB
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingFile !== null}
                    onClick={() =>
                      handleDownloadReleaseFile(
                        releaseMeta.patchZip.url,
                        releaseMeta.patchZip.filename,
                        'zip'
                      )
                    }
                    className="min-h-[58px] px-3.5 py-2.5 rounded-xl bg-[#1a2b20] hover:bg-[#233b2c] disabled:opacity-60 border border-[#2f5e40] text-[#86efac] flex items-center gap-2.5 transition-colors text-left"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {downloadingFile === releaseMeta.patchZip.filename
                          ? 'กำลังดาวน์โหลด...'
                          : 'ไฟล์ Patch (ZIP)'}
                      </div>
                      <div className="text-[10px] text-[#bbf7d0]/80 font-mono truncate">
                        {releaseMeta.patchZip.fileCount ?? 0} ไฟล์ · {releaseMeta.patchZip.sizeKb} KB
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingFile !== null}
                    onClick={() =>
                      handleDownloadReleaseFile(
                        releaseMeta.patchDiff.url,
                        releaseMeta.patchDiff.filename,
                        'text'
                      )
                    }
                    className="min-h-[58px] px-3.5 py-2.5 rounded-xl bg-[#1b1b26] hover:bg-[#252534] disabled:opacity-60 border border-[#2f2f40] text-[#e4e4ea] flex items-center gap-2.5 transition-colors text-left"
                  >
                    <FileDiff className="w-4 h-4 shrink-0 text-[#9fb2dc]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {downloadingFile === releaseMeta.patchDiff.filename
                          ? 'กำลังดาวน์โหลด...'
                          : 'ไฟล์ Diff (.patch)'}
                      </div>
                      <div className="text-[10px] text-[#9898a3] font-mono truncate">
                        Unified Diff · {releaseMeta.patchDiff.sizeKb} KB
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingFile !== null}
                    onClick={() =>
                      handleDownloadReleaseFile(
                        releaseMeta.manifest.url,
                        releaseMeta.manifest.filename,
                        'text'
                      )
                    }
                    className="min-h-[58px] px-3.5 py-2.5 rounded-xl bg-[#1b1b26] hover:bg-[#252534] disabled:opacity-60 border border-[#2f2f40] text-[#e4e4ea] flex items-center gap-2.5 transition-colors text-left"
                  >
                    <FileText className="w-4 h-4 shrink-0 text-[#fcd34d]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {downloadingFile === releaseMeta.manifest.filename
                          ? 'กำลังดาวน์โหลด...'
                          : 'Manifest ตรวจสอบ'}
                      </div>
                      <div className="text-[10px] text-[#9898a3] font-mono truncate">
                        {releaseMeta.manifest.filename}
                      </div>
                    </div>
                  </button>
                </div>

                <p className="text-[11px] text-[#8e8e9c] leading-relaxed">
                  วิธีใช้กับ Vercel: แตกไฟล์ <strong className="text-[#d4d4dc]">Full ZIP</strong>{' '}
                  อัปโหลดขึ้น GitHub แล้วเชื่อมกับ Vercel (ตั้งค่า <strong className="text-[#d4d4dc]">vercel.json</strong>{' '}
                  มาให้พร้อมแล้ว) และอย่าลืมเพิ่มโดเมน Vercel ใน{' '}
                  <strong className="text-[#d4d4dc]">Firebase Console → Authentication → Authorized domains</strong>{' '}
                  · หมายเหตุ: หากไม่ต้องการให้ดาวน์โหลดซอร์สโค้ดผ่าน URL ตรงบนเว็บจริง สามารถลบโฟลเดอร์{' '}
                  <span className="font-mono text-[#a1a1aa]">public/releases/</span> ออกหลังดาวน์โหลดได้ครับ
                </p>
              </>
            ) : releaseLoadError ? (
              <p className="text-xs text-[#9898a3]">
                ยังไม่มีไฟล์แพ็กเกจใน <span className="font-mono">public/releases/</span> — สามารถสร้างใหม่ได้ด้วยคำสั่ง{' '}
                <span className="font-mono text-[#e4e4ea]">npm run release:patch</span>
              </p>
            ) : (
              <p className="text-xs text-[#9898a3]">กำลังโหลดรายการไฟล์แพ็กเกจ...</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
