# views rec. (`v1.15.0`)

โปรแกรมบันทึกวีดีโอแบบแบ่งครึ่งหน้าจอซ้าย-ขวา (โหลดคลิปวีดีโอคู่กับกล้องหน้า/หลัง พร้อมกล้องลอย บันทึกหน้าจอ ปรับความละเอียดได้ ซิงก์ลิงก์สาขา Real-time ผ่าน Firebase Cloud Firestore รองรับโหมดแอดมินกดหมดอายุเอง และรองรับ PWA ติดตั้งเป็นทางลัดบนหน้าจอมือถือ)

**สร้างสรรโดย ช่างหน่อยชุมแพ 0992256601**

## คำสั่งใช้งานหลัก

```bash
npm install
npm run dev            # รันทดสอบที่พอร์ต 3000
npm run build          # สร้างไฟล์สำหรับใช้งานจริง (dist/)
npm run lint           # ตรวจสอบ TypeScript
npm run release        # สร้างไฟล์ Full ZIP + Patch ZIP + .patch + Manifest สำหรับเวอร์ชันปัจจุบัน
npm run release:patch  # รันเลขเวอร์ชันขึ้นอัตโนมัติ (เช่น 1.7.0 -> 1.7.1) แล้วสร้าง Full + Patch ทันที
npm run release:minor  # รันเลขเวอร์ชันรอง (เช่น 1.7.0 -> 1.8.0) แล้วสร้าง Full + Patch ทันที
```

## การรันเลขเวอร์ชันและแพ็กเกจอัปโหลด

ทุกครั้งที่แก้ไขโปรแกรม ใช้คำสั่ง `npm run release:patch` (หรือแก้ 2 จุดพร้อมกัน: `src/version.ts` และ `package.json`) ระบบจะสร้างไฟล์ไว้ในโฟลเดอร์ `releases/`:
- `views-rec-v<version>-full.zip` — ไฟล์อัปโหลดแบบเต็มครบทุกไฟล์ทุกโฟลเดอร์ (ไม่มี `node_modules/`, `dist/`, `dev-dist/` และมีเพียง `index.html` ไฟล์เดียว)
- `views-rec-v<version>-patch.zip` — เฉพาะไฟล์ที่เพิ่ม/แก้ไขจากเวอร์ชันก่อนหน้า (เหมาะสำหรับอัปโหลดทับผ่านมือถือ)
- `views-rec-v<version>.patch` — ไฟล์ Unified Diff มาตรฐาน
- `MANIFEST-v<version>.txt` — รายการไฟล์ทั้งหมด, จำนวนไฟล์ที่เปลี่ยน และค่า SHA-256 ตรวจสอบความครบถ้วน
- คัดลอกเฉพาะชุดล่าสุดไปไว้ที่ `public/releases/` เพื่อให้กดดาวน์โหลดได้จากในหน้า Admin โดยตรง (สำหรับนำไปขึ้น Vercel / GitHub)

## รายการไฟล์และโฟลเดอร์สำหรับอัปโหลดขึ้น GitHub (ครบทั้งโปรเจกต์)

> **ข้อสำคัญเมื่อดาวน์โหลด/อัปโหลดผ่านมือถือ**
> - **ไม่ต้องอัปโหลด/ไม่จำเป็นต้องมี** โฟลเดอร์ที่สร้างอัตโนมัติ: `node_modules/`, `dist/`, `dev-dist/`, `.git/`, `.aistudio/`
> - ไฟล์ที่ขึ้นต้นด้วยจุด (`.env.example`, `.gitignore`) อาจถูกซ่อนโดยแอปจัดการไฟล์บนมือถือ ให้เปิดโหมด "แสดงไฟล์ที่ซ่อน (Show hidden files)" หากต้องการดูครบ
> - ไฟล์ `public/assets/aistudio/` เป็นเพียงภาพแคปหน้าจอเก่าที่อัปโหลดไว้ (ไม่ได้ใช้ในโปรแกรม)
> - โปรเจกต์นี้ใช้ `bun.lock` เมื่อรัน `npm install` บนเครื่องใหม่ ระบบจะสร้าง `node_modules/` และ `package-lock.json` ให้อัตโนมัติ
> - ใช้เพียง **`index.html` ที่โฟลเดอร์หลักไฟล์เดียว** (ไม่มีไฟล์ `.html` อื่นเพิ่ม)
> - หากเชื่อมต่อผ่านปุ่ม GitHub ใน AI Studio จะซิงก์ไฟล์ซอร์สโค้ดทั้งหมดขึ้น Repository ให้อัตโนมัติแบบครบทุกโฟลเดอร์

### ไฟล์ที่ระดับราก (Root)
- `.env.example`
- `.gitignore`
- `bun.lock`
- `eslint.config.mjs` *(ตรวจสอบความปลอดภัย Firestore Rules)*
- `firebase-applet-config.json` *(การตั้งค่า Firebase โปรเจกต์)*
- `firebase-blueprint.json` *(โครงสร้างฐานข้อมูล Firestore)*
- `firestore.rules` *(กฎความปลอดภัยฐานข้อมูล Firestore)*
- `index.html` *(ไฟล์ HTML หลักไฟล์เดียวของ Vite)*
- `metadata.json`
- `package.json`
- `README.md`
- `security_spec.md`
- `tsconfig.json`
- `vercel.json` *(ตั้งค่า SPA Rewrite สำหรับอัปโหลดขึ้น Vercel)*
- `vite.config.ts`

### โฟลเดอร์ `public/` (ไอคอนทางลัดมือถือ & PWA)
- `public/apple-touch-icon.png` (180×180 สำหรับ iOS)
- `public/favicon-32x32.png`
- `public/icon.svg`
- `public/pwa-192x192.png`
- `public/pwa-512x512.png`
- `public/pwa-maskable-512x512.png` (เว้นขอบปลอดภัยสำหรับ Android)

### โฟลเดอร์ `src/`
- `src/App.tsx`
- `src/firebase.ts` *(เชื่อมต่อ Firebase Auth & Cloud Firestore)*
- `src/index.css`
- `src/main.tsx`
- `src/version.ts`
- `src/assets/images/views_rec_icon_1797734852245.jpg`

#### `src/components/`
- `AdminAuthModal.tsx`
- `AdminPanel.tsx`
- `AudioMixerModal.tsx`
- `BranchAccessGate.tsx`
- `CameraPane.tsx`
- `ClipPane.tsx`
- `ControlDock.tsx`
- `ErrorBoundary.tsx`
- `ExpiryAlertPopup.tsx`
- `FloatingCameraWindow.tsx`
- `FloatingVideoWindow.tsx`
- `PreviewModal.tsx`
- `PWAInstallButton.tsx`
- `ResolutionModal.tsx`
- `ScreenRecordModal.tsx`
- `SplashScreen.tsx`
- `StudioHeader.tsx`

#### `src/hooks/`
- `useBranchStore.ts`
- `useCameraStream.ts`
- `usePWAInstall.ts`
- `useScreenRecorder.ts`
- `useSplitRecorder.ts`

#### `src/types/`
- `branch.ts`
- `studio.ts`

#### `src/utils/`
- `branchExcel.ts` *(ส่งออก/นำเข้าไฟล์ตาราง `.csv` UTF-8 BOM เปิดใน Excel/Google Sheets ได้ทันที และสำรอง `.json`)*
- `crypto.ts`
- `media.ts`

### โฟลเดอร์ `scripts/`
- `scripts/release.mjs` *(สคริปต์รันเลขเวอร์ชันอัตโนมัติและสร้างไฟล์ Full ZIP, Patch ZIP, `.patch` และ Manifest)*
