#!/usr/bin/env node
/**
 * Automated Release & Patch Packager for views rec.
 *
 * Generates inside ./releases/:
 *   1. views-rec-v<version>-full.zip   (complete clean upload package, NO node_modules/dist/dev-dist)
 *   2. views-rec-v<version>-patch.zip  (ONLY files added/changed since previous baseline snapshot)
 *   3. views-rec-v<version>.patch      (standard unified diff .patch file)
 *   4. MANIFEST-v<version>.txt         (Thai release manifest + SHA-256 checksums + HTML check)
 *
 * Usage:
 *   node scripts/release.mjs                 # package current version
 *   node scripts/release.mjs --bump=patch    # bump x.y.Z then package
 *   node scripts/release.mjs --bump=minor    # bump x.Y.0 then package
 *   node scripts/release.mjs --bump=major    # bump X.0.0 then package
 *   node scripts/release.mjs --bump=patch --note="คำอธิบายการแก้ไข"
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RELEASES_DIR = path.join(ROOT, 'releases');
const BASELINE_DIR = path.join(RELEASES_DIR, '.baseline');

const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  'dev-dist',
  '.git',
  '.aistudio',
  'releases',
  '__pycache__',
]);

const EXCLUDE_PREFIXES = ['public/assets/aistudio/', 'public/releases/'];
const EXCLUDE_EXTS = ['.zip', '.patch'];

function parseArgs(argv) {
  const opts = { bump: null, note: null, keepBaseline: false };
  for (const arg of argv) {
    if (arg.startsWith('--bump=')) opts.bump = arg.slice('--bump='.length).trim();
    else if (arg.startsWith('--note=')) opts.note = arg.slice('--note='.length).trim();
    else if (arg === '--keep-baseline') opts.keepBaseline = true;
  }
  return opts;
}

function bumpSemver(current, type) {
  const clean = current.replace(/^v/, '').trim();
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`Invalid version format: ${current}`);
  }
  let [major, minor, patch] = parts;
  if (type === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (type === 'minor') {
    minor += 1;
    patch = 0;
  } else if (type === 'patch') {
    patch += 1;
  } else {
    throw new Error(`Unknown bump type: ${type} (use patch | minor | major)`);
  }
  return `${major}.${minor}.${patch}`;
}

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function applyVersionBump(nextVersion, noteText) {
  const vTag = `v${nextVersion}`;
  const today = getTodayIso();

  // 1) package.json
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const prevVersion = pkg.version;
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  // 2) src/version.ts
  const verPath = path.join(ROOT, 'src/version.ts');
  let verSrc = fs.readFileSync(verPath, 'utf8');
  verSrc = verSrc.replace(/export const APP_VERSION = '[^']+';/, `export const APP_VERSION = '${vTag}';`);
  verSrc = verSrc.replace(/export const APP_BUILD_DATE = '[^']+';/, `export const APP_BUILD_DATE = '${today}';`);
  const summary = (noteText || `อัปเดตเวอร์ชัน ${vTag} พร้อมสร้างไฟล์ Full และ Patch`).replace(/'/g, "\\'");
  const entry = `  {\n    version: '${vTag}',\n    date: '${today}',\n    summary:\n      '${summary}',\n  },\n`;
  verSrc = verSrc.replace(
    /export const APP_CHANGELOG: ChangelogEntry\[] = \[\r?\n/,
    (match) => `${match}${entry}`
  );
  fs.writeFileSync(verPath, verSrc, 'utf8');

  // 3) README.md header
  const readmePath = path.join(ROOT, 'README.md');
  if (fs.existsSync(readmePath)) {
    let readme = fs.readFileSync(readmePath, 'utf8');
    readme = readme.replace(/^# views rec\. \(`v[^`]+`\)/m, `# views rec. (\`${vTag}\`)`);
    fs.writeFileSync(readmePath, readme, 'utf8');
  }

  console.log(`VERSION_BUMPED: v${prevVersion} -> ${vTag}`);
  return { prevVersion, nextVersion };
}

function collectFiles(baseDir) {
  const out = [];
  function walk(current) {
    const entries = fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (EXCLUDE_DIRS.has(entry.name)) continue;
        walk(path.join(current, entry.name));
      } else if (entry.isFile()) {
        const fullPath = path.join(current, entry.name);
        const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
        if (EXCLUDE_PREFIXES.some((p) => rel.startsWith(p))) continue;
        if (EXCLUDE_EXTS.some((ext) => entry.name.endsWith(ext))) continue;
        out.push(rel);
      }
    }
  }
  walk(baseDir);
  return out;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function createZip(zipPath, fileList, baseDir) {
  const pyScript = `
import json, os, sys, zipfile
zip_path = sys.argv[1]
base_dir = sys.argv[2]
files = json.loads(sys.stdin.read())
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for rel in files:
        full = os.path.join(base_dir, rel)
        if os.path.isfile(full):
            zf.write(full, arcname=rel)
`;
  execFileSync('python3', ['-c', pyScript, zipPath, baseDir], {
    input: JSON.stringify(fileList),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

function generateUnifiedPatch(changedFiles, deletedFiles, fromLabel, toLabel) {
  const pyScript = `
import difflib, json, os, sys
root = sys.argv[1]
baseline = sys.argv[2]
payload = json.loads(sys.stdin.read())
changed = payload["changed"]
deleted = payload["deleted"]
from_label = payload["fromLabel"]
to_label = payload["toLabel"]
out = [
    "# views rec. Unified Patch",
    f"# From: {from_label}",
    f"# To:   {to_label}",
    "",
]
def read_lines(p):
    with open(p, "rb") as f:
        data = f.read()
    if b"\\x00" in data[:4096]:
        return None
    return data.decode("utf-8", errors="replace").splitlines(keepends=True)

for rel in changed:
    old_p = os.path.join(baseline, rel)
    new_p = os.path.join(root, rel)
    has_old = os.path.isfile(old_p)
    old_lines = read_lines(old_p) if has_old else []
    new_lines = read_lines(new_p)
    if old_lines is None or new_lines is None:
        out.append(f"diff --git a/{rel} b/{rel}")
        out.append(f"Binary file {'modified' if has_old else 'added'}: {rel}")
        out.append("")
        continue
    diff = list(difflib.unified_diff(
        old_lines,
        new_lines,
        fromfile=f"a/{rel}" if has_old else "/dev/null",
        tofile=f"b/{rel}",
        n=3,
    ))
    if diff:
        out.append(f"diff --git a/{rel} b/{rel}")
        for line in diff:
            out.append(line.rstrip("\\r\\n"))
        out.append("")

for rel in deleted:
    old_p = os.path.join(baseline, rel)
    old_lines = read_lines(old_p)
    if old_lines is None:
        out.append(f"diff --git a/{rel} b/{rel}")
        out.append(f"Binary file deleted: {rel}")
        out.append("")
        continue
    diff = list(difflib.unified_diff(
        old_lines,
        [],
        fromfile=f"a/{rel}",
        tofile="/dev/null",
        n=3,
    ))
    if diff:
        out.append(f"diff --git a/{rel} b/{rel}")
        for line in diff:
            out.append(line.rstrip("\\r\\n"))
        out.append("")

sys.stdout.write("\\n".join(out) + "\\n")
`;
  return execFileSync('python3', ['-c', pyScript, ROOT, BASELINE_DIR], {
    input: JSON.stringify({
      changed: changedFiles,
      deleted: deletedFiles,
      fromLabel,
      toLabel,
    }),
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024,
  });
}

function syncBaseline(fileList) {
  fs.rmSync(BASELINE_DIR, { recursive: true, force: true });
  fs.mkdirSync(BASELINE_DIR, { recursive: true });
  for (const rel of fileList) {
    const src = path.join(ROOT, rel);
    const dst = path.join(BASELINE_DIR, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  let prevLabel = 'initial';
  const baselinePkgPath = path.join(BASELINE_DIR, 'package.json');
  if (fs.existsSync(baselinePkgPath)) {
    const bPkg = JSON.parse(fs.readFileSync(baselinePkgPath, 'utf8'));
    prevLabel = `v${bPkg.version}`;
  }

  if (opts.bump) {
    const nextVer = bumpSemver(pkg.version, opts.bump);
    applyVersionBump(nextVer, opts.note);
  }

  const finalPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const version = finalPkg.version;
  const vTag = `v${version}`;

  fs.mkdirSync(RELEASES_DIR, { recursive: true });

  const allFiles = collectFiles(ROOT);
  const htmlFiles = allFiles.filter((f) => f.toLowerCase().endsWith('.html'));
  if (htmlFiles.length !== 1 || htmlFiles[0] !== 'index.html') {
    throw new Error(`Expected ONLY root index.html, found: ${JSON.stringify(htmlFiles)}`);
  }

  // Compare with baseline snapshot (if present)
  const hasBaseline = fs.existsSync(BASELINE_DIR);
  const baselineFiles = hasBaseline ? collectFiles(BASELINE_DIR) : [];
  const baselineSet = new Set(baselineFiles);
  const currentSet = new Set(allFiles);

  const addedFiles = [];
  const modifiedFiles = [];
  const deletedFiles = [];

  for (const rel of allFiles) {
    if (!baselineSet.has(rel)) {
      addedFiles.push(rel);
    } else {
      const hCur = sha256File(path.join(ROOT, rel));
      const hOld = sha256File(path.join(BASELINE_DIR, rel));
      if (hCur !== hOld) modifiedFiles.push(rel);
    }
  }
  for (const rel of baselineFiles) {
    if (!currentSet.has(rel)) deletedFiles.push(rel);
  }

  const patchFileList = [...addedFiles, ...modifiedFiles].sort();

  const fullZipName = `views-rec-${vTag}-full.zip`;
  const patchZipName = `views-rec-${vTag}-patch.zip`;
  const patchDiffName = `views-rec-${vTag}.patch`;
  const manifestName = `MANIFEST-${vTag}.txt`;

  const fullZipPath = path.join(RELEASES_DIR, fullZipName);
  const patchZipPath = path.join(RELEASES_DIR, patchZipName);
  const patchDiffPath = path.join(RELEASES_DIR, patchDiffName);
  const manifestPath = path.join(RELEASES_DIR, manifestName);

  createZip(fullZipPath, allFiles, ROOT);
  createZip(patchZipPath, patchFileList, ROOT);

  const patchContent = generateUnifiedPatch(patchFileList, deletedFiles, prevLabel, vTag);
  fs.writeFileSync(patchDiffPath, patchContent, 'utf8');

  const fullSizeKb = (fs.statSync(fullZipPath).size / 1024).toFixed(1);
  const patchSizeKb = (fs.statSync(patchZipPath).size / 1024).toFixed(1);
  const diffSizeKb = (fs.statSync(patchDiffPath).size / 1024).toFixed(1);

  const manifestLines = [
    `==========================================================`,
    `views rec. — Release Manifest (${vTag})`,
    `สร้างสรรโดย ช่างหน่อยชุมแพ 0992256601`,
    `วันที่สร้างแพ็กเกจ: ${new Date().toISOString()}`,
    `เทียบกับเวอร์ชันก่อนหน้า: ${prevLabel}`,
    `==========================================================`,
    ``,
    `[ไฟล์สำหรับอัปโหลด]`,
    `1. ${fullZipName} (${fullSizeKb} KB, ${allFiles.length} ไฟล์) — แพ็กเกจเต็มครบทุกไฟล์ทุกโฟลเดอร์`,
    `2. ${patchZipName} (${patchSizeKb} KB, ${patchFileList.length} ไฟล์) — เฉพาะไฟล์ที่เพิ่ม/แก้ไขรอบนี้`,
    `3. ${patchDiffName} (${diffSizeKb} KB) — ไฟล์ Unified Diff สำหรับ apply ด้วย git apply`,
    ``,
    `[ตรวจสอบ HTML]`,
    `พบไฟล์ .html ทั้งหมด ${htmlFiles.length} ไฟล์: ${htmlFiles.join(', ')} (ถูกต้อง)`,
    ``,
    `[รายการไฟล์ที่เปลี่ยนแปลง (${prevLabel} -> ${vTag})]`,
    `เพิ่มใหม่ (${addedFiles.length}):`,
    ...(addedFiles.length ? addedFiles.map((f) => `  + ${f}`) : ['  (ไม่มี)']),
    `แก้ไข (${modifiedFiles.length}):`,
    ...(modifiedFiles.length ? modifiedFiles.map((f) => `  ~ ${f}`) : ['  (ไม่มี)']),
    `ลบออก (${deletedFiles.length}):`,
    ...(deletedFiles.length ? deletedFiles.map((f) => `  - ${f}`) : ['  (ไม่มี)']),
    ``,
    `[รายการไฟล์ทั้งหมดใน Full Package (${allFiles.length} ไฟล์) + SHA-256]`,
    ...allFiles.map((rel) => {
      const size = fs.statSync(path.join(ROOT, rel)).size;
      const hash = sha256File(path.join(ROOT, rel)).slice(0, 12);
      return `  ${rel}  (${size} bytes)  sha256:${hash}`;
    }),
    ``,
  ];
  fs.writeFileSync(manifestPath, manifestLines.join('\n'), 'utf8');

  // Mirror ONLY the latest release bundle into public/releases/ for in-app Admin download buttons
  const publicReleasesDir = path.join(ROOT, 'public', 'releases');
  fs.rmSync(publicReleasesDir, { recursive: true, force: true });
  fs.mkdirSync(publicReleasesDir, { recursive: true });
  fs.copyFileSync(fullZipPath, path.join(publicReleasesDir, fullZipName));
  fs.copyFileSync(patchZipPath, path.join(publicReleasesDir, patchZipName));
  fs.copyFileSync(patchDiffPath, path.join(publicReleasesDir, patchDiffName));
  fs.copyFileSync(manifestPath, path.join(publicReleasesDir, manifestName));

  const latestMeta = {
    version: vTag,
    prevVersion: prevLabel,
    builtAt: new Date().toISOString(),
    htmlCount: htmlFiles.length,
    full: {
      filename: fullZipName,
      url: `/releases/${fullZipName}`,
      sizeKb: Number(fullSizeKb),
      fileCount: allFiles.length,
    },
    patchZip: {
      filename: patchZipName,
      url: `/releases/${patchZipName}`,
      sizeKb: Number(patchSizeKb),
      fileCount: patchFileList.length,
    },
    patchDiff: {
      filename: patchDiffName,
      url: `/releases/${patchDiffName}`,
      sizeKb: Number(diffSizeKb),
    },
    manifest: {
      filename: manifestName,
      url: `/releases/${manifestName}`,
    },
    changedFiles: patchFileList,
  };
  fs.writeFileSync(
    path.join(publicReleasesDir, 'latest.json'),
    `${JSON.stringify(latestMeta, null, 2)}\n`,
    'utf8'
  );

  if (!opts.keepBaseline) {
    syncBaseline(allFiles);
  }

  console.log(`RELEASE_OK: ${vTag}`);
  console.log(`  FULL:     releases/${fullZipName} (${fullSizeKb} KB, ${allFiles.length} files)`);
  console.log(`  PATCHZIP: releases/${patchZipName} (${patchSizeKb} KB, ${patchFileList.length} files)`);
  console.log(`  DIFF:     releases/${patchDiffName} (${diffSizeKb} KB)`);
  console.log(`  MANIFEST: releases/${manifestName}`);
  console.log(`  PUBLIC:   public/releases/latest.json (ready for Admin download buttons)`);
}

main();
