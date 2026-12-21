import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isVerifiedBootstrappedAdmin,
  resolveGoogleRedirectResult,
  signInAdminWithGoogle,
  signInAdminWithGoogleRedirect,
  signOutFirebase,
} from '../firebase';
import { addDaysToExpiry, isBranchExpired, type BranchRecord } from '../types/branch';
import { generateBranchSlug, hashBranchPassword } from '../utils/crypto';

const LEGACY_STORAGE_KEY = 'views_rec_branches_v1';
const BRANCH_ID_REGEX = /^[a-zA-Z0-9_-]{3,48}$/;

function readLegacyLocalBranches(): BranchRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BranchRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.slug === 'string' &&
        typeof item.name === 'string'
    );
  } catch {
    return [];
  }
}

function mapDocToBranch(id: string, data: DocumentData): BranchRecord {
  const createdRaw = data.createdAt;
  const createdMs =
    createdRaw instanceof Timestamp
      ? createdRaw.toMillis()
      : typeof createdRaw === 'number' && Number.isFinite(createdRaw)
      ? createdRaw
      : Date.now();

  const expiresAt =
    typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs)
      ? data.expiresAtMs
      : 0;

  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    slug: typeof data.slug === 'string' ? data.slug : id,
    username: typeof data.username === 'string' ? data.username : '',
    passwordHash: typeof data.passwordHash === 'string' ? data.passwordHash : '',
    passwordSalt: typeof data.passwordSalt === 'string' ? data.passwordSalt : '',
    createdAt: createdMs,
    expiresAt,
    forcedExpired: Boolean(data.forcedExpired),
    note: typeof data.note === 'string' ? data.note : '',
  };
}

export interface CreateBranchInput {
  name: string;
  slug?: string;
  username: string;
  password: string;
  expiresAt: number;
  note?: string;
}

export function useBranchStore(activeBranchSlug: string | null) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [activeBranchDoc, setActiveBranchDoc] = useState<BranchRecord | null>(null);
  const [branchLoading, setBranchLoading] = useState<boolean>(Boolean(activeBranchSlug));
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [legacyLocalBranches, setLegacyLocalBranches] = useState<BranchRecord[]>(() =>
    activeBranchSlug ? [] : readLegacyLocalBranches()
  );

  const [expiredAlertIds, setExpiredAlertIds] = useState<string[]>([]);
  const [expiryEpoch, setExpiryEpoch] = useState<number>(0);

  const prevExpiredSetRef = useRef<Set<string>>(new Set());
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const branchesRef = useRef<BranchRecord[]>([]);
  const ownerUidMapRef = useRef<Map<string, string>>(new Map());

  const isCloudAdmin = isVerifiedBootstrappedAdmin(firebaseUser);

  useEffect(() => {
    branchesRef.current = branches;
  }, [branches]);

  // 1) Observe Firebase Auth readiness and handle returning Google Redirect sign-in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });

    resolveGoogleRedirectResult()
      .then(async (redirectUser) => {
        if (!redirectUser) return;
        if (!isVerifiedBootstrappedAdmin(redirectUser)) {
          await signOutFirebase();
          setCloudError(
            `บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ กรุณาเข้าสู่ระบบด้วย ${BOOTSTRAPPED_ADMIN_EMAIL}`
          );
        }
      })
      .catch((err) => {
        const code = (err as { code?: string })?.code ?? '';
        if (code && code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          if (code === 'auth/unauthorized-domain') {
            setCloudError(
              `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase กรุณาเพิ่มใน Firebase Console → Authentication → Settings → Authorized domains`
            );
          } else {
            setCloudError(`เข้าสู่ระบบ Google ไม่สำเร็จ (${code})`);
          }
        }
      });

    return unsub;
  }, []);

  // 2) Single-document real-time listener for branch link users (?branch=<slug>)
  useEffect(() => {
    if (!activeBranchSlug) {
      setActiveBranchDoc(null);
      setBranchLoading(false);
      return;
    }

    if (!BRANCH_ID_REGEX.test(activeBranchSlug)) {
      setActiveBranchDoc(null);
      setBranchLoading(false);
      return;
    }

    setBranchLoading(true);
    const path = `branches/${activeBranchSlug}`;
    const ref = doc(db, 'branches', activeBranchSlug);

    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setActiveBranchDoc(mapDocToBranch(snap.id, snap.data()));
        } else {
          setActiveBranchDoc(null);
        }
        setBranchLoading(false);
        setExpiryEpoch((e) => e + 1);
      },
      (error) => {
        setBranchLoading(false);
        setCloudError('ไม่สามารถเชื่อมต่อข้อมูลสาขาจากคลาวด์ได้');
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch {
          // Already logged structured error context
        }
      }
    );

    return unsub;
  }, [activeBranchSlug]);

  // 3) Admin real-time collection listener (ONLY when verified Admin is signed in)
  useEffect(() => {
    if (activeBranchSlug) return;
    if (!authReady || !isCloudAdmin) {
      setBranches([]);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    setCloudError(null);
    const path = 'branches';
    const q = query(collection(db, path), limit(200));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: BranchRecord[] = [];
        const uidMap = new Map<string, string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (typeof data.ownerUid === 'string') {
            uidMap.set(docSnap.id, data.ownerUid);
          }
          list.push(mapDocToBranch(docSnap.id, data));
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        ownerUidMapRef.current = uidMap;
        setBranches(list);
        setCloudLoading(false);

        const expiredNow = new Set(list.filter((b) => isBranchExpired(b)).map((b) => b.id));
        prevExpiredSetRef.current = expiredNow;
        setExpiryEpoch((e) => e + 1);
      },
      (error) => {
        setCloudLoading(false);
        setCloudError('ไม่สามารถโหลดตารางลิงก์สาขาจาก Firebase ได้');
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Already logged structured error context
        }
      }
    );

    return unsub;
  }, [activeBranchSlug, authReady, isCloudAdmin]);

  // 4) Lightweight 1-second expiry transition watcher — triggers state ONLY when a branch flips expired
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      const targetList = activeBranchSlug
        ? activeBranchDoc
          ? [activeBranchDoc]
          : []
        : branchesRef.current;

      const currentExpired = new Set<string>();
      const newlyExpired: string[] = [];

      for (const b of targetList) {
        if (isBranchExpired(b, now)) {
          currentExpired.add(b.id);
          if (!prevExpiredSetRef.current.has(b.id) && !dismissedIdsRef.current.has(b.id)) {
            newlyExpired.push(b.id);
          }
        }
      }

      const changed =
        currentExpired.size !== prevExpiredSetRef.current.size ||
        Array.from(currentExpired).some((id) => !prevExpiredSetRef.current.has(id));

      if (changed) {
        prevExpiredSetRef.current = currentExpired;
        setExpiryEpoch((e) => e + 1);
      }

      if (!activeBranchSlug && newlyExpired.length > 0) {
        setExpiredAlertIds((prev) => Array.from(new Set([...prev, ...newlyExpired])));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [activeBranchDoc, activeBranchSlug]);

  const formatGoogleAuthError = useCallback((code: string): string => {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase — ให้ไปที่ Firebase Console → Authentication → Settings → Authorized domains แล้วเพิ่ม "${host}" จากนั้นรีเฟรชหน้านี้`;
    }
    if (code === 'auth/popup-blocked') {
      return 'เบราว์เซอร์บล็อกป๊อปอัป กรุณากดปุ่ม "เข้าสู่ระบบแบบมือถือ (Redirect)" ด้านล่างแทน';
    }
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return 'อุปกรณ์นี้ไม่รองรับหน้าต่างป๊อปอัป กรุณากดปุ่ม "เข้าสู่ระบบแบบมือถือ (Redirect)" แทน';
    }
    if (code === 'auth/network-request-failed') {
      return 'เชื่อมต่อเครือข่ายไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
    }
    return code
      ? `ไม่สามารถเข้าสู่ระบบ Google ได้ (${code}) ลองกดปุ่ม "เข้าสู่ระบบแบบมือถือ (Redirect)" แทน`
      : 'ไม่สามารถเข้าสู่ระบบ Google ได้ กรุณาลองกดปุ่ม "เข้าสู่ระบบแบบมือถือ (Redirect)" แทน';
  }, []);

  const connectAdminGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    setCloudError(null);
    try {
      const user = await signInAdminWithGoogle();
      if (!isVerifiedBootstrappedAdmin(user)) {
        await signOutFirebase();
        const msg = `บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ กรุณาเข้าสู่ระบบด้วย ${BOOTSTRAPPED_ADMIN_EMAIL}`;
        setCloudError(msg);
        return { ok: false, error: msg };
      }
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false };
      }
      const msg = formatGoogleAuthError(code);
      setCloudError(msg);
      return { ok: false, error: msg };
    }
  }, [formatGoogleAuthError]);

  const connectAdminGoogleRedirect = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    setCloudError(null);
    try {
      await signInAdminWithGoogleRedirect();
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = formatGoogleAuthError(code);
      setCloudError(msg);
      return { ok: false, error: msg };
    }
  }, [formatGoogleAuthError]);

  const disconnectAdminGoogle = useCallback(async () => {
    await signOutFirebase();
    setBranches([]);
  }, []);

  const createBranch = useCallback(
    async (input: CreateBranchInput): Promise<BranchRecord> => {
      if (!firebaseUser || !isCloudAdmin) {
        throw new Error('กรุณาเชื่อมต่อบัญชี Google ผู้ดูแลระบบก่อนสร้างลิงก์สาขา');
      }

      const rawSlug = (input.slug?.trim() || generateBranchSlug())
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 48);
      const validRaw = rawSlug.length >= 3 ? rawSlug : generateBranchSlug();
      const finalSlug = branchesRef.current.some((b) => b.slug === validRaw)
        ? generateBranchSlug()
        : validRaw;

      const { hash, salt } = await hashBranchPassword(input.password);
      const safeName = input.name.trim().slice(0, 80);
      const safeUser = input.username.trim().slice(0, 48);
      const safeNote = (input.note ?? '').trim().slice(0, 200);
      const safeExpires = Math.max(0, Math.min(4102444800000, Math.floor(input.expiresAt)));

      const path = `branches/${finalSlug}`;
      try {
        await setDoc(doc(db, 'branches', finalSlug), {
          name: safeName,
          slug: finalSlug,
          username: safeUser,
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          expiresAtMs: safeExpires,
          forcedExpired: false,
          note: safeNote,
          ownerUid: firebaseUser.uid,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      dismissedIdsRef.current.delete(finalSlug);
      return {
        id: finalSlug,
        name: safeName,
        slug: finalSlug,
        username: safeUser,
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: Date.now(),
        expiresAt: safeExpires,
        forcedExpired: false,
        note: safeNote,
      };
    },
    [firebaseUser, isCloudAdmin]
  );

  const toggleInstantExpire = useCallback(
    async (id: string) => {
      if (!isCloudAdmin) return;
      const target = branchesRef.current.find((b) => b.id === id);
      if (!target) return;

      const now = Date.now();
      const shouldExpire = !target.forcedExpired && target.expiresAt > now;
      const nextForced = shouldExpire;
      const nextExpiry = shouldExpire
        ? target.expiresAt
        : target.expiresAt <= now
        ? now + 24 * 60 * 60 * 1000
        : target.expiresAt;

      dismissedIdsRef.current.delete(id);
      const path = `branches/${id}`;
      try {
        await updateDoc(doc(db, 'branches', id), {
          forcedExpired: nextForced,
          expiresAtMs: nextExpiry,
          updatedAt: serverTimestamp(),
        });
        if (!nextForced) {
          setExpiredAlertIds((prev) => prev.filter((itemId) => itemId !== id));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudAdmin]
  );

  const adjustExpiryDays = useCallback(
    async (id: string, deltaDays: number) => {
      if (!isCloudAdmin) return;
      const target = branchesRef.current.find((b) => b.id === id);
      if (!target) return;

      const now = Date.now();
      const nextExpiry = Math.max(
        0,
        Math.min(4102444800000, Math.floor(addDaysToExpiry(target.expiresAt, deltaDays, now)))
      );
      const nextForced = deltaDays > 0 ? false : target.forcedExpired;

      if (nextExpiry > now) {
        dismissedIdsRef.current.delete(id);
      }
      const path = `branches/${id}`;
      try {
        await updateDoc(doc(db, 'branches', id), {
          expiresAtMs: nextExpiry,
          forcedExpired: nextForced,
          updatedAt: serverTimestamp(),
        });
        if (deltaDays > 0) {
          setExpiredAlertIds((prev) => prev.filter((itemId) => itemId !== id));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudAdmin]
  );

  const setCustomExpiry = useCallback(
    async (id: string, expiresAt: number) => {
      if (!isCloudAdmin) return;
      const target = branchesRef.current.find((b) => b.id === id);
      if (!target) return;

      const now = Date.now();
      const safeExpiry = Math.max(0, Math.min(4102444800000, Math.floor(expiresAt)));
      const nextForced = safeExpiry > now ? false : target.forcedExpired;
      dismissedIdsRef.current.delete(id);

      const path = `branches/${id}`;
      try {
        await updateDoc(doc(db, 'branches', id), {
          expiresAtMs: safeExpiry,
          forcedExpired: nextForced,
          updatedAt: serverTimestamp(),
        });
        if (safeExpiry > now) {
          setExpiredAlertIds((prev) => prev.filter((itemId) => itemId !== id));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudAdmin]
  );

  const resetBranchPassword = useCallback(
    async (id: string, newPassword: string) => {
      if (!isCloudAdmin) return;
      const { hash, salt } = await hashBranchPassword(newPassword);
      const path = `branches/${id}`;
      try {
        await updateDoc(doc(db, 'branches', id), {
          passwordHash: hash,
          passwordSalt: salt,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudAdmin]
  );

  const deleteBranch = useCallback(
    async (id: string) => {
      if (!isCloudAdmin) return;
      dismissedIdsRef.current.delete(id);
      setExpiredAlertIds((prev) => prev.filter((itemId) => itemId !== id));
      const path = `branches/${id}`;
      try {
        await deleteDoc(doc(db, 'branches', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudAdmin]
  );

  const replaceBranches = useCallback(
    async (incomingList: BranchRecord[]) => {
      if (!firebaseUser || !isCloudAdmin) return;
      const existingBySlug = new Map(branchesRef.current.map((b) => [b.slug, b]));
      const batch = writeBatch(db);
      let ops = 0;

      for (const b of incomingList.slice(0, 100)) {
        const safeSlug = b.slug.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 48);
        if (!BRANCH_ID_REGEX.test(safeSlug)) continue;
        const ref = doc(db, 'branches', safeSlug);
        const existing = existingBySlug.get(safeSlug);

        if (existing) {
          batch.update(ref, {
            name: b.name.trim().slice(0, 80),
            username: b.username.trim().slice(0, 48),
            note: (b.note ?? '').trim().slice(0, 200),
            expiresAtMs: Math.max(0, Math.min(4102444800000, Math.floor(b.expiresAt))),
            forcedExpired: Boolean(b.forcedExpired),
            passwordHash: b.passwordHash || existing.passwordHash,
            passwordSalt: b.passwordSalt || existing.passwordSalt,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            name: b.name.trim().slice(0, 80),
            slug: safeSlug,
            username: b.username.trim().slice(0, 48),
            passwordHash: b.passwordHash ?? '',
            passwordSalt: b.passwordSalt ?? '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            expiresAtMs: Math.max(0, Math.min(4102444800000, Math.floor(b.expiresAt))),
            forcedExpired: Boolean(b.forcedExpired),
            note: (b.note ?? '').trim().slice(0, 200),
            ownerUid: firebaseUser.uid,
          });
        }
        ops += 1;
      }

      if (ops > 0) {
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'branches');
        }
      }
    },
    [firebaseUser, isCloudAdmin]
  );

  const migrateLegacyBranchesToCloud = useCallback(async () => {
    if (!firebaseUser || !isCloudAdmin || legacyLocalBranches.length === 0) return 0;
    await replaceBranches(legacyLocalBranches);
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore
    }
    const count = legacyLocalBranches.length;
    setLegacyLocalBranches([]);
    return count;
  }, [firebaseUser, isCloudAdmin, legacyLocalBranches, replaceBranches]);

  const dismissAlerts = useCallback((ids?: string[]) => {
    setExpiredAlertIds((prev) => {
      const toDismiss = ids ?? prev;
      toDismiss.forEach((id) => dismissedIdsRef.current.add(id));
      return ids ? prev.filter((id) => !ids.includes(id)) : [];
    });
  }, []);

  const triggerExpiredAlertCheck = useCallback(() => {
    const now = Date.now();
    const expiredIds = branchesRef.current
      .filter((b) => isBranchExpired(b, now))
      .map((b) => b.id);
    if (expiredIds.length > 0) {
      setExpiredAlertIds(expiredIds);
    }
  }, []);

  return {
    authReady,
    firebaseUser,
    isCloudAdmin,
    branches,
    activeBranchDoc,
    branchLoading,
    cloudLoading,
    cloudError,
    legacyLocalCount: legacyLocalBranches.length,
    expiryEpoch,
    expiredAlertIds,
    connectAdminGoogle,
    connectAdminGoogleRedirect,
    disconnectAdminGoogle,
    createBranch,
    toggleInstantExpire,
    adjustExpiryDays,
    setCustomExpiry,
    resetBranchPassword,
    deleteBranch,
    replaceBranches,
    migrateLegacyBranchesToCloud,
    dismissAlerts,
    triggerExpiredAlertCheck,
  };
}
