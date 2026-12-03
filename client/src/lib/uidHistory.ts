import { scopedStorageKey } from "@/lib/migrationPage";
export type UidGame = "hsr" | "genshin" | "zzz";

export type UidHistoryEntry = {
  uid: string;
  label?: string;
  updatedAt: number;
};

type UidStoreV1 = Partial<Record<UidGame, string>>;
type UidStoreV2 = Partial<Record<UidGame, UidHistoryEntry[]>>;

const STORAGE_KEY_V1 = scopedStorageKey("stellar-atelier.uid-history.v1");
const STORAGE_KEY_V2 = scopedStorageKey("stellar-atelier.uid-history.v2");

const GAMES: readonly UidGame[] = ["hsr", "genshin", "zzz"];
export const MAX_UID_HISTORY_ENTRIES = 5;
export const MAX_UID_LABEL_LENGTH = 20;

export function isValidUidForGame(game: UidGame, uid: string) {
  return game === "zzz" ? /^\d{8,10}$/.test(uid) : /^\d{9,10}$/.test(uid);
}

function getStorage(storage?: Pick<Storage, "getItem" | "setItem">) {
  if (storage) return storage;
  if (typeof window === "undefined") return undefined;
  return window.localStorage;
}

export function normalizeUidLabel(label?: string): string | undefined {
  if (typeof label !== "string") return undefined;
  const trimmed = label.trim().slice(0, MAX_UID_LABEL_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeEntries(game: UidGame, rawList: unknown): UidHistoryEntry[] {
  if (!Array.isArray(rawList)) return [];
  const deduped = new Map<string, UidHistoryEntry>();
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as { uid?: unknown; label?: unknown; updatedAt?: unknown };
    const uid = typeof candidate.uid === "string" ? candidate.uid.trim() : "";
    if (!isValidUidForGame(game, uid)) continue;
    const updatedAt = typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt) ? candidate.updatedAt : 0;
    const label = normalizeUidLabel(typeof candidate.label === "string" ? candidate.label : undefined);
    const existing = deduped.get(uid);
    if (!existing || updatedAt > existing.updatedAt) {
      deduped.set(uid, label ? { uid, label, updatedAt } : { uid, updatedAt });
    }
  }
  return Array.from(deduped.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_UID_HISTORY_ENTRIES);
}

function readMigratedV1Store(target: Pick<Storage, "getItem" | "setItem">): UidStoreV2 {
  try {
    const rawV1 = target.getItem(STORAGE_KEY_V1);
    if (!rawV1) return {};
    const parsedV1 = JSON.parse(rawV1) as UidStoreV1;
    if (!parsedV1 || typeof parsedV1 !== "object") return {};
    const migrated: UidStoreV2 = {};
    for (const game of GAMES) {
      const uid = typeof parsedV1[game] === "string" ? parsedV1[game]!.trim() : "";
      if (isValidUidForGame(game, uid)) {
        migrated[game] = [{ uid, updatedAt: 0 }];
      }
    }
    return migrated;
  } catch {
    return {};
  }
}

function readStoreV2(target: Pick<Storage, "getItem" | "setItem">): UidStoreV2 {
  const rawV2 = target.getItem(STORAGE_KEY_V2);
  if (rawV2 === null) {
    return readMigratedV1Store(target);
  }
  const parsed = JSON.parse(rawV2) as UidStoreV2;
  if (!parsed || typeof parsed !== "object") return {};
  const result: UidStoreV2 = {};
  for (const game of GAMES) {
    if (Array.isArray(parsed[game])) {
      result[game] = sanitizeEntries(game, parsed[game]);
    }
  }
  return result;
}

function writeStoreV2(target: Pick<Storage, "getItem" | "setItem">, store: UidStoreV2) {
  target.setItem(STORAGE_KEY_V2, JSON.stringify(store));
}

export function loadUidHistory(game: UidGame, storage?: Pick<Storage, "getItem" | "setItem">): UidHistoryEntry[] {
  try {
    const target = getStorage(storage);
    if (!target) return [];
    const store = readStoreV2(target);
    return store[game] ?? [];
  } catch {
    return [];
  }
}

export function loadLastUid(game: UidGame, storage?: Pick<Storage, "getItem" | "setItem">): string {
  return loadUidHistory(game, storage)[0]?.uid ?? "";
}

export function saveLastUid(
  game: UidGame,
  uid: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
  now: number = Date.now(),
) {
  const normalizedUid = uid.trim();
  if (!isValidUidForGame(game, normalizedUid)) return;
  try {
    const target = getStorage(storage);
    if (!target) return;
    const store = readStoreV2(target);
    const current = store[game] ?? [];
    const existing = current.find((entry) => entry.uid === normalizedUid);
    const nextEntry: UidHistoryEntry = existing?.label
      ? { uid: normalizedUid, label: existing.label, updatedAt: now }
      : { uid: normalizedUid, updatedAt: now };
    const nextList = [nextEntry, ...current.filter((entry) => entry.uid !== normalizedUid)]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_UID_HISTORY_ENTRIES);
    writeStoreV2(target, { ...store, [game]: nextList });
  } catch {
    // Storage access can be disabled by browser privacy settings; lookup remains available without persistence.
  }
}

export function updateUidLabel(
  game: UidGame,
  uid: string,
  label: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): UidHistoryEntry[] {
  try {
    const target = getStorage(storage);
    if (!target) return [];
    const store = readStoreV2(target);
    const current = store[game] ?? [];
    const normalizedLabel = normalizeUidLabel(label);
    const nextList = current.map((entry) => {
      if (entry.uid !== uid) return entry;
      return normalizedLabel
        ? { uid: entry.uid, label: normalizedLabel, updatedAt: entry.updatedAt }
        : { uid: entry.uid, updatedAt: entry.updatedAt };
    });
    writeStoreV2(target, { ...store, [game]: nextList });
    return nextList;
  } catch {
    return [];
  }
}

export function removeUidHistoryEntry(
  game: UidGame,
  uid: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { entries: UidHistoryEntry[]; removed: UidHistoryEntry | null; previousIndex: number } {
  try {
    const target = getStorage(storage);
    if (!target) return { entries: [], removed: null, previousIndex: -1 };
    const store = readStoreV2(target);
    const current = store[game] ?? [];
    const previousIndex = current.findIndex((entry) => entry.uid === uid);
    if (previousIndex === -1) {
      return { entries: current, removed: null, previousIndex: -1 };
    }
    const removed = current[previousIndex];
    const nextList = current.filter((entry) => entry.uid !== uid);
    writeStoreV2(target, { ...store, [game]: nextList });
    return { entries: nextList, removed, previousIndex };
  } catch {
    return { entries: [], removed: null, previousIndex: -1 };
  }
}

export function restoreUidHistoryEntry(
  game: UidGame,
  entry: UidHistoryEntry,
  previousIndex?: number,
  storage?: Pick<Storage, "getItem" | "setItem">,
): UidHistoryEntry[] {
  if (!isValidUidForGame(game, entry.uid)) return loadUidHistory(game, storage);
  try {
    const target = getStorage(storage);
    if (!target) return [];
    const store = readStoreV2(target);
    const current = (store[game] ?? []).filter((item) => item.uid !== entry.uid);
    const cleanLabel = normalizeUidLabel(entry.label);
    const restored: UidHistoryEntry = cleanLabel
      ? { uid: entry.uid, label: cleanLabel, updatedAt: entry.updatedAt }
      : { uid: entry.uid, updatedAt: entry.updatedAt };
    const insertAt = typeof previousIndex === "number" && previousIndex >= 0
      ? Math.min(previousIndex, current.length)
      : 0;
    const nextList = [
      ...current.slice(0, insertAt),
      restored,
      ...current.slice(insertAt),
    ]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_UID_HISTORY_ENTRIES);
    writeStoreV2(target, { ...store, [game]: nextList });
    return nextList;
  } catch {
    return [];
  }
}
