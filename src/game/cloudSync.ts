import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
} from '../lib/firebase';
import { BELT_FINISH_ORDER } from './beltFinishes';
import { SKIN_ORDER } from './skins';
import { THEME_ORDER } from './themes';
import type {
  BeltFinishId,
  LeaderboardEntry,
  PersistentSave,
  ThemeId,
  TileSkinId,
} from './types';

// Validation constants mirrored verbatim from firebase-blueprint.json
const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DISPLAY_TAG_RE = /^[a-zA-Z0-9 _-]{1,16}$/;
const DATE_KEY_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const LEADERBOARD_LIMIT = 25;

export interface GlobalLeaderboardRow {
  id: string;
  ownerId: string;
  displayTag: string;
  score: number;
  level: number;
  bestCombo: number;
  themeId: ThemeId;
  dateKey?: string;
}

export interface CloudSyncResult {
  ok: boolean;
  quotaExceeded?: boolean;
  merged?: Partial<PersistentSave>;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function validThemeId(val: unknown): ThemeId {
  return typeof val === 'string' && (THEME_ORDER as readonly string[]).includes(val)
    ? (val as ThemeId)
    : 'nordic';
}

function validSkinId(val: unknown): TileSkinId {
  return typeof val === 'string' && (SKIN_ORDER as readonly string[]).includes(val)
    ? (val as TileSkinId)
    : 'classic';
}

function validBeltFinishId(val: unknown): BeltFinishId {
  return typeof val === 'string' && (BELT_FINISH_ORDER as readonly string[]).includes(val)
    ? (val as BeltFinishId)
    : 'classic';
}

function sanitizeOptionalDateKey(val: unknown): string {
  return typeof val === 'string' && DATE_KEY_RE.test(val) ? val : '';
}

function sanitizeUniqueIds<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T
): T[] {
  const out = new Set<T>([fallback]);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && (allowed as readonly string[]).includes(item)) {
        out.add(item as T);
      }
      if (out.size >= 8) break;
    }
  }
  return Array.from(out).slice(0, 8);
}

/** Build a short, non-PII arcade tag from display name (never email). */
export function buildSafeDisplayTag(rawName?: string | null): string {
  const firstWord = (rawName ?? '').trim().split(/\s+/)[0] ?? '';
  const cleaned = firstWord.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  if (cleaned.length >= 1 && DISPLAY_TAG_RE.test(cleaned)) {
    return cleaned;
  }
  return 'Player';
}

function getVerifiedUid(): string | null {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified || !ID_RE.test(user.uid)) return null;
  return user.uid;
}

export async function fetchGlobalLeaderboard(
  mode: 'classic' | 'daily',
  dateKey?: string
): Promise<{ rows: GlobalLeaderboardRow[]; error: 'none' | 'quota' | 'offline' }> {
  if (!db) return { rows: [], error: 'offline' };
  const isDaily = mode === 'daily';
  const safeDate = isDaily && dateKey && DATE_KEY_RE.test(dateKey) ? dateKey : '';
  if (isDaily && !safeDate) return { rows: [], error: 'none' };

  const path = isDaily
    ? `leaderboards_daily/${safeDate}/entries`
    : 'leaderboards_classic';

  try {
    const q = isDaily
      ? query(
          collection(db, path),
          where('dateKey', '==', safeDate),
          where('score', '>=', 0),
          orderBy('score', 'desc'),
          orderBy(documentId(), 'asc'),
          limit(LEADERBOARD_LIMIT)
        )
      : query(
          collection(db, path),
          where('score', '>=', 0),
          orderBy('score', 'desc'),
          orderBy(documentId(), 'asc'),
          limit(LEADERBOARD_LIMIT)
        );

    const snap = await getDocs(q);
    const rows: GlobalLeaderboardRow[] = [];
    snap.forEach((d) => {
      const data = d.data();
      rows.push({
        id: d.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : d.id,
        displayTag: buildSafeDisplayTag(
          typeof data.displayTag === 'string' ? data.displayTag : 'Player'
        ),
        score: clampInt(data.score, 0, 10000000, 0),
        level: clampInt(data.level, 1, 10000, 1),
        bestCombo: clampInt(data.bestCombo, 1, 500, 1),
        themeId: validThemeId(data.themeId),
        dateKey: typeof data.dateKey === 'string' ? data.dateKey : undefined,
      });
    });
    return { rows, error: 'none' };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return { rows: [], error: 'quota' };
    }
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // Keep UI responsive and non-blocking on network/rules fallback
    }
    return { rows: [], error: 'offline' };
  }
}

export async function submitGlobalScore(
  entry: LeaderboardEntry,
  activeTheme: ThemeId
): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!db || !uid) return false;
  if (entry.mode !== 'classic' && entry.mode !== 'daily') return false;

  const isDaily = entry.mode === 'daily';
  const safeDate =
    isDaily && entry.dateKey && DATE_KEY_RE.test(entry.dateKey) ? entry.dateKey : '';
  if (isDaily && !safeDate) return false;

  const docPath = isDaily
    ? `leaderboards_daily/${safeDate}/entries/${uid}`
    : `leaderboards_classic/${uid}`;
  const docRef = isDaily
    ? doc(db, 'leaderboards_daily', safeDate, 'entries', uid)
    : doc(db, 'leaderboards_classic', uid);

  const safeTag = buildSafeDisplayTag(auth?.currentUser?.displayName);
  const safeScore = clampInt(entry.score, 0, 10000000, 0);
  const safeLevel = clampInt(entry.level, 1, 10000, 1);
  const safeCombo = clampInt(entry.bestCombo, 1, 500, 1);
  const safeTheme = validThemeId(activeTheme);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      const payload = isDaily
        ? {
            ownerId: uid,
            displayTag: safeTag,
            dateKey: safeDate,
            score: safeScore,
            level: safeLevel,
            bestCombo: safeCombo,
            themeId: safeTheme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        : {
            ownerId: uid,
            displayTag: safeTag,
            score: safeScore,
            level: safeLevel,
            bestCombo: safeCombo,
            themeId: safeTheme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
      await setDoc(docRef, payload);
      return true;
    }

    const prevScore = clampInt(existingSnap.data().score, 0, 10000000, 0);
    if (safeScore <= prevScore) {
      return true;
    }
    await updateDoc(docRef, {
      displayTag: safeTag,
      score: safeScore,
      level: safeLevel,
      bestCombo: safeCombo,
      themeId: safeTheme,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) return false;
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch {
      // Never block game win flow
    }
    return false;
  }
}

export async function syncCloudSave(local: PersistentSave): Promise<CloudSyncResult> {
  const uid = getVerifiedUid();
  if (!db || !uid) return { ok: false };

  const path = `users/${uid}/save/state`;
  const docRef = doc(db, 'users', uid, 'save', 'state');

  try {
    const snap = await getDoc(docRef);
    const remote = snap.exists() ? snap.data() : null;

    const mergedThemes = sanitizeUniqueIds<ThemeId>(
      [...(local.unlockedThemes ?? ['nordic']), ...(Array.isArray(remote?.unlockedThemes) ? remote.unlockedThemes : [])],
      THEME_ORDER,
      'nordic'
    );
    const mergedSkins = sanitizeUniqueIds<TileSkinId>(
      [...(local.unlockedSkins ?? ['classic']), ...(Array.isArray(remote?.unlockedSkins) ? remote.unlockedSkins : [])],
      SKIN_ORDER,
      'classic'
    );
    const mergedBelts = sanitizeUniqueIds<BeltFinishId>(
      [...(local.unlockedBeltFinishes ?? ['classic']), ...(Array.isArray(remote?.unlockedBeltFinishes) ? remote.unlockedBeltFinishes : [])],
      BELT_FINISH_ORDER,
      'classic'
    );

    const localLastClaim = sanitizeOptionalDateKey(local.lastClaimDate);
    const remoteLastClaim = sanitizeOptionalDateKey(remote?.lastClaimDate);
    const mergedLastClaim = localLastClaim >= remoteLastClaim ? localLastClaim : remoteLastClaim;

    const localLastSpin = sanitizeOptionalDateKey(local.lastSpinDate);
    const remoteLastSpin = sanitizeOptionalDateKey(remote?.lastSpinDate);
    const mergedLastSpin = localLastSpin >= remoteLastSpin ? localLastSpin : remoteLastSpin;

    const mergedState = {
      level: Math.max(
        clampInt(local.level, 1, 10000, 1),
        clampInt(remote?.level, 1, 10000, 1)
      ),
      coins: Math.max(
        clampInt(local.coins, 0, 10000000, 80),
        clampInt(remote?.coins, 0, 10000000, 0)
      ),
      highScore: Math.max(
        clampInt(local.highScore, 0, 10000000, 0),
        clampInt(remote?.highScore, 0, 10000000, 0)
      ),
      bestCombo: Math.max(
        clampInt(local.bestCombo, 1, 500, 1),
        clampInt(remote?.bestCombo, 1, 500, 1)
      ),
      totalClears: Math.max(
        clampInt(local.totalClears, 0, 100000000, 0),
        clampInt(remote?.totalClears, 0, 100000000, 0)
      ),
      dailyStreak: Math.max(
        clampInt(local.dailyStreak, 0, 3650, 0),
        clampInt(remote?.dailyStreak, 0, 3650, 0)
      ),
      winStreak: Math.max(
        clampInt(local.winStreak, 0, 10000, 0),
        clampInt(remote?.winStreak, 0, 10000, 0)
      ),
      lastClaimDate: mergedLastClaim,
      lastSpinDate: mergedLastSpin,
      activeTheme: validThemeId(local.activeTheme),
      activeSkin: validSkinId(local.activeSkin),
      activeBeltFinish: validBeltFinishId(local.activeBeltFinish),
      unlockedThemes: mergedThemes,
      unlockedSkins: mergedSkins,
      unlockedBeltFinishes: mergedBelts,
      boosterHammer: Math.max(
        clampInt(local.boosterInventory?.hammer, 0, 99, 0),
        clampInt(remote?.boosterHammer, 0, 99, 0)
      ),
      boosterShuffle: Math.max(
        clampInt(local.boosterInventory?.shuffle, 0, 99, 0),
        clampInt(remote?.boosterShuffle, 0, 99, 0)
      ),
      boosterUndo: Math.max(
        clampInt(local.boosterInventory?.undo, 0, 99, 0),
        clampInt(remote?.boosterUndo, 0, 99, 0)
      ),
    };

    if (!remote) {
      await setDoc(docRef, {
        ownerId: uid,
        ...mergedState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...mergedState,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ok: true,
      merged: {
        level: mergedState.level,
        coins: mergedState.coins,
        highScore: mergedState.highScore,
        bestCombo: mergedState.bestCombo,
        totalClears: mergedState.totalClears,
        dailyStreak: mergedState.dailyStreak,
        winStreak: mergedState.winStreak,
        lastClaimDate: mergedState.lastClaimDate || undefined,
        lastSpinDate: mergedState.lastSpinDate || undefined,
        unlockedThemes: mergedState.unlockedThemes,
        unlockedSkins: mergedState.unlockedSkins,
        unlockedBeltFinishes: mergedState.unlockedBeltFinishes,
        boosterInventory: {
          hammer: mergedState.boosterHammer,
          shuffle: mergedState.boosterShuffle,
          undo: mergedState.boosterUndo,
        },
      },
    };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return { ok: false, quotaExceeded: true };
    }
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Non-fatal fallback: keep local progress untouched
    }
    return { ok: false };
  }
}

/** Supports App Store & Play Store user-initiated cloud data deletion. */
export async function deleteCloudUserData(todayDateKey?: string): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!db || !uid) return false;

  try {
    await deleteDoc(doc(db, 'users', uid, 'save', 'state'));
    await deleteDoc(doc(db, 'leaderboards_classic', uid));
    if (todayDateKey && DATE_KEY_RE.test(todayDateKey)) {
      await deleteDoc(doc(db, 'leaderboards_daily', todayDateKey, 'entries', uid));
    }
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/save/state`);
    } catch {
      // Return false so UI can show gentle retry state
    }
    return false;
  }
}
