export const APP_NAME = 'views rec.';
export const APP_VERSION = 'v1.8.0';
export const APP_BUILD_DATE = '2026-12-20';
export const APP_CREDIT = 'สร้างสรรโดย ช่างหน่อยชุมแพ 0992256601';

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
}

export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v1.8.0',
    date: '2026-12-20',
    summary:
      'เพิ่มปุ่มดาวน์โหลดไฟล์เต็ม (Full ZIP), ไฟล์ Patch (.zip/.patch) และ Manifest ในหน้า Admin พร้อม vercel.json สำหรับอัปโหลดขึ้น Vercel',
  },
  {
    version: 'v1.7.0',
    date: '2026-12-19',
    summary:
      'เพิ่มสคริปต์สร้างไฟล์อัปโหลดแบบเต็ม (Full ZIP), ไฟล์ Patch (Patch ZIP + .patch diff) พร้อม Manifest ตรวจสอบครบทุกไฟล์ และระบบรันเลขเวอร์ชันอัตโนมัติ (npm run release:patch / release:minor)',
  },
  {
    version: 'v1.6.0',
    date: '2026-12-19',
    summary:
      'เพิ่มโหมดลิงก์ "แอดมินกดหมดอายุเอง" พร้อมการ์ดควบคุมบนมือถือให้กดสั่งหมดอายุทันทีได้โดยไม่ต้องเลื่อนตาราง, เพิ่มหน้าต่างแจ้งเตือนฝั่ง User ให้ติดต่อแอดมิน ช่างหน่อยชุมแพ 0992256601 พร้อมปุ่มโทร/คัดลอกเบอร์, เพิ่ม dev-dist/ ใน .gitignore และตรวจสอบรายการไฟล์ซอร์สโค้ดครบถ้วน',
  },
  {
    version: 'v1.5.0',
    date: '2026-12-19',
    summary:
      'เปิดใช้งาน Firebase Cloud Firestore ซิงก์ลิงก์สาขา วันหมดอายุ และสั่งหมดอายุทันทีแบบ Real-time ข้ามทุกเครื่องทุกสาขา พร้อมยืนยันสิทธิ์ผู้ดูแลผ่าน Google',
  },
  {
    version: 'v1.4.0',
    date: '2026-12-19',
    summary:
      'เพิ่มหน้า Admin จัดการลิงก์สาขา, วันหมดอายุแบบ Real-time, ส่งออก/นำเข้า Excel, Popup แจ้งเตือนหมดอายุ, หน้าบูตสกรีน, ระบบรันเวอร์ชัน และไอคอนทางลัด PWA บนมือถือ',
  },
  {
    version: 'v1.3.0',
    date: '2026-12-19',
    summary: 'เพิ่มการปรับความละเอียดกล้อง/วีดีโอ, FPS และโหมดลื่นสุด',
  },
  {
    version: 'v1.2.0',
    date: '2026-12-19',
    summary: 'แก้ไขปัญหาเสียง/ภาพค้างขณะบันทึก และเพิ่มตัวนับถอยหลัง 90 วินาที',
  },
  {
    version: 'v1.1.0',
    date: '2026-12-19',
    summary: 'รองรับกล้องลอยปรับขนาด/ย้ายตำแหน่ง กล้องเสริม และปุ่มบันทึกหน้าจอ',
  },
  {
    version: 'v1.0.0',
    date: '2026-12-19',
    summary: 'เวอร์ชันเริ่มต้น views rec. บันทึกวีดีโอแบ่งครึ่งหน้าจอซ้าย-ขวา',
  },
];
