import {
  buildBranchUrl,
  formatRemainingTH,
  formatThaiDateTime,
  isBranchExpired,
  isBranchExpiringSoon,
  isManualNoExpiry,
  type BranchRecord,
} from '../types/branch';
import { generateBranchSlug } from './crypto';

const EXCEL_HEADERS = [
  'ลำดับ',
  'ชื่อสาขา',
  'รหัสลิงก์ (Slug)',
  'ลิงก์สาขา',
  'User',
  'วันที่สร้าง',
  'วันหมดอายุ',
  'ISO หมดอายุ',
  'สถานะ',
  'คงเหลือ',
  'หมายเหตุ',
] as const;

// Neutralize spreadsheet formula injection and properly escape CSV values
function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getDateStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// RFC 4180 CSV parser supporting quoted fields & Thai UTF-8 text
function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function unescapeFormulaPrefix(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("'") ? trimmed.slice(1) : trimmed;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports branch links as UTF-8 BOM CSV (.csv), which opens directly in
 * Microsoft Excel, Google Sheets, and Apple Numbers with accurate Thai text.
 */
export function exportBranchesToExcel(branches: BranchRecord[], nowMs = Date.now()): void {
  const lines: string[] = [EXCEL_HEADERS.map((h) => escapeCsvCell(h)).join(',')];

  if (branches.length === 0) {
    lines.push(
      ['', 'ยังไม่มีข้อมูลสาขา', '', '', '', '', '', '', '', '', '']
        .map((c) => escapeCsvCell(c))
        .join(',')
    );
  } else {
    branches.forEach((b, idx) => {
      const expired = isBranchExpired(b, nowMs);
      const soon = isBranchExpiringSoon(b, nowMs);
      const statusLabel = expired ? 'หมดอายุ' : soon ? 'ใกล้หมดอายุ' : 'ใช้งานได้';

      const values: (string | number)[] = [
        idx + 1,
        b.name,
        b.slug,
        buildBranchUrl(b.slug),
        b.username,
        formatThaiDateTime(b.createdAt),
        formatThaiDateTime(b.expiresAt),
        isManualNoExpiry(b.expiresAt) ? 'MANUAL' : new Date(b.expiresAt).toISOString(),
        statusLabel,
        formatRemainingTH(b.expiresAt, b.forcedExpired, nowMs),
        b.note || '',
      ];
      lines.push(values.map((c) => escapeCsvCell(c)).join(','));
    });
  }

  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel displays Thai characters cleanly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `views-rec-branches-${getDateStamp()}.csv`);
}

export function exportBranchesBackupJson(branches: BranchRecord[]): void {
  const payload = {
    app: 'views rec.',
    exportedAt: new Date().toISOString(),
    branches,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `views-rec-branches-backup-${getDateStamp()}.json`);
}

export async function importBranchesFromFile(
  file: File,
  existing: BranchRecord[]
): Promise<{ imported: BranchRecord[]; addedCount: number; updatedCount: number }> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as { branches?: unknown } | unknown[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.branches)
      ? parsed.branches
      : [];

    const bySlug = new Map(existing.map((b) => [b.slug, b]));
    let addedCount = 0;
    let updatedCount = 0;

    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<BranchRecord>;
      if (typeof item.name !== 'string' || !item.name.trim()) continue;
      const slug =
        typeof item.slug === 'string' && item.slug.trim() ? item.slug.trim() : generateBranchSlug();
      const prev = bySlug.get(slug);
      const record: BranchRecord = {
        id:
          typeof item.id === 'string' && item.id
            ? item.id
            : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: item.name.trim().slice(0, 80),
        slug: slug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || generateBranchSlug(),
        username: typeof item.username === 'string' ? item.username.trim().slice(0, 48) : slug,
        passwordHash: typeof item.passwordHash === 'string' ? item.passwordHash : prev?.passwordHash ?? '',
        passwordSalt: typeof item.passwordSalt === 'string' ? item.passwordSalt : prev?.passwordSalt ?? '',
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : Date.now(),
        expiresAt:
          typeof item.expiresAt === 'number' && Number.isFinite(item.expiresAt)
            ? item.expiresAt
            : Date.now() + 30 * 24 * 60 * 60 * 1000,
        forcedExpired: Boolean(item.forcedExpired),
        note: typeof item.note === 'string' ? item.note.slice(0, 200) : '',
      };
      if (prev) updatedCount += 1;
      else addedCount += 1;
      bySlug.set(record.slug, record);
    }

    return {
      imported: Array.from(bySlug.values()).sort((a, b) => b.createdAt - a.createdAt),
      addedCount,
      updatedCount,
    };
  }

  // CSV import (.csv)
  const text = await file.text();
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    throw new Error('ไฟล์ CSV ไม่มีข้อมูลสาขา');
  }

  const headers = rows[0].map((h) => h.trim());
  const colIndex = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.toLowerCase() === c.toLowerCase()));

  const idxName = colIndex(['ชื่อสาขา', 'name']);
  const idxSlug = colIndex(['รหัสลิงก์ (Slug)', 'slug']);
  const idxUser = colIndex(['User', 'username']);
  const idxIso = colIndex(['ISO หมดอายุ', 'expiresAt']);
  const idxStatus = colIndex(['สถานะ', 'status']);
  const idxNote = colIndex(['หมายเหตุ', 'note']);

  if (idxName === -1) {
    throw new Error('ไม่พบคอลัมน์ "ชื่อสาขา" ในไฟล์');
  }

  const bySlug = new Map(existing.map((b) => [b.slug, b]));
  let addedCount = 0;
  let updatedCount = 0;

  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r];
    const rawName = unescapeFormulaPrefix(cols[idxName] ?? '');
    if (!rawName || rawName === 'ยังไม่มีข้อมูลสาขา') continue;

    const slugRaw = idxSlug >= 0 ? unescapeFormulaPrefix(cols[idxSlug] ?? '') : '';
    const slug = (slugRaw || generateBranchSlug()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const username =
      idxUser >= 0 ? unescapeFormulaPrefix(cols[idxUser] ?? '') || slug : slug;
    const note = idxNote >= 0 ? unescapeFormulaPrefix(cols[idxNote] ?? '') : '';
    const isoExpiry = idxIso >= 0 ? (cols[idxIso] ?? '').trim() : '';
    const parsedTime = isoExpiry ? Date.parse(isoExpiry) : NaN;
    const statusText = idxStatus >= 0 ? (cols[idxStatus] ?? '').trim() : '';
    const prev = bySlug.get(slug);

    const record: BranchRecord = {
      id: prev?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: rawName.slice(0, 80),
      slug,
      username: username.slice(0, 48),
      passwordHash: prev?.passwordHash ?? '',
      passwordSalt: prev?.passwordSalt ?? '',
      createdAt: prev?.createdAt ?? Date.now(),
      expiresAt: Number.isFinite(parsedTime)
        ? parsedTime
        : prev?.expiresAt ?? Date.now() + 30 * 24 * 60 * 60 * 1000,
      forcedExpired: statusText === 'หมดอายุ' ? prev?.forcedExpired ?? false : false,
      note: note.slice(0, 200),
    };

    if (prev) updatedCount += 1;
    else addedCount += 1;
    bySlug.set(slug, record);
  }

  return {
    imported: Array.from(bySlug.values()).sort((a, b) => b.createdAt - a.createdAt),
    addedCount,
    updatedCount,
  };
}
