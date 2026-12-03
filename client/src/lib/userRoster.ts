import { scopedStorageKey } from "@/lib/migrationPage";
import { useCallback, useSyncExternalStore } from "react";

export const ROSTER_STORAGE_KEY = scopedStorageKey("stellar-atelier.roster.v1");

const ROSTER_VERSION = 1 as const;
const IDENTITY_KEY_RE = /^(hsr|genshin|zzz):[A-Za-z0-9._-]{1,64}$/;
const MAX_ENTRIES = 5000;

export type UserRosterSnapshot = {
  readonly owned: readonly string[];
  readonly favorites: readonly string[];
  readonly ownedSet: ReadonlySet<string>;
  readonly favoriteSet: ReadonlySet<string>;
};

export type ImportRosterResult =
  | { ok: true; ownedCount: number; favoriteCount: number }
  | { ok: false; error: "invalid_json" | "invalid_schema" };

type StoredRosterPayload = {
  version: 1;
  owned: string[];
  favorites: string[];
};

const EMPTY_SNAPSHOT: UserRosterSnapshot = Object.freeze({
  owned: Object.freeze([]),
  favorites: Object.freeze([]),
  ownedSet: new Set<string>(),
  favoriteSet: new Set<string>(),
});

let cachedRaw: string | null | undefined = undefined;
let cachedSnapshot: UserRosterSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();
let storageListenerBound = false;

export function isValidRosterIdentityKey(value: unknown): value is string {
  return typeof value === "string" && IDENTITY_KEY_RE.test(value.trim());
}

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function dedupeValidKeys(items: unknown[]): string[] | null {
  if (items.length > MAX_ENTRIES) return null;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") return null;
    const trimmed = item.trim();
    if (!IDENTITY_KEY_RE.test(trimmed)) return null;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

function buildSnapshot(owned: string[], favorites: string[]): UserRosterSnapshot {
  const ownedCopy = Object.freeze([...owned]);
  const favoritesCopy = Object.freeze([...favorites]);
  return Object.freeze({
    owned: ownedCopy,
    favorites: favoritesCopy,
    ownedSet: new Set(ownedCopy),
    favoriteSet: new Set(favoritesCopy),
  });
}

function parseRawPayload(raw: string | null): UserRosterSnapshot {
  if (!raw) return EMPTY_SNAPSHOT;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY_SNAPSHOT;
    const record = parsed as Record<string, unknown>;
    if (record.version !== ROSTER_VERSION) return EMPTY_SNAPSHOT;
    if (!Array.isArray(record.owned) || !Array.isArray(record.favorites)) return EMPTY_SNAPSHOT;
    const owned = dedupeValidKeys(record.owned);
    const favorites = dedupeValidKeys(record.favorites);
    if (!owned || !favorites) return EMPTY_SNAPSHOT;
    if (owned.length === 0 && favorites.length === 0) return EMPTY_SNAPSHOT;
    return buildSnapshot(owned, favorites);
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function ensureStorageListener() {
  if (storageListenerBound || typeof window === "undefined") return;
  storageListenerBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key === ROSTER_STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      notifyListeners();
    }
  });
}

export function getRosterSnapshot(): UserRosterSnapshot {
  const storage = getStorage();
  const raw = storage ? storage.getItem(ROSTER_STORAGE_KEY) : null;
  if (raw === cachedRaw) return cachedSnapshot;
  cachedRaw = raw;
  cachedSnapshot = parseRawPayload(raw);
  return cachedSnapshot;
}

function subscribeRoster(listener: () => void): () => void {
  ensureStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persistRoster(owned: string[], favorites: string[]) {
  const payload: StoredRosterPayload = {
    version: ROSTER_VERSION,
    owned,
    favorites,
  };
  const serialized = JSON.stringify(payload);
  const storage = getStorage();
  try {
    storage?.setItem(ROSTER_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota errors gracefully
  }
  cachedRaw = serialized;
  cachedSnapshot = owned.length === 0 && favorites.length === 0 ? EMPTY_SNAPSHOT : buildSnapshot(owned, favorites);
  notifyListeners();
}

export function toggleRosterOwned(identityKey: string): boolean {
  if (!isValidRosterIdentityKey(identityKey)) return false;
  const key = identityKey.trim();
  const current = getRosterSnapshot();
  const exists = current.ownedSet.has(key);
  const nextOwned = exists ? current.owned.filter((item) => item !== key) : [...current.owned, key];
  persistRoster(nextOwned, [...current.favorites]);
  return !exists;
}

export function addRosterOwnedBulk(identityKeys: readonly string[]): number {
  const current = getRosterSnapshot();
  const ownedSet = new Set(current.owned);
  const nextOwned = [...current.owned];
  let added = 0;
  for (const rawKey of identityKeys) {
    if (!isValidRosterIdentityKey(rawKey)) continue;
    const key = rawKey.trim();
    if (!ownedSet.has(key)) {
      ownedSet.add(key);
      nextOwned.push(key);
      added += 1;
    }
  }
  if (added > 0) {
    persistRoster(nextOwned, [...current.favorites]);
  }
  return added;
}

export function toggleRosterFavorite(identityKey: string): boolean {
  if (!isValidRosterIdentityKey(identityKey)) return false;
  const key = identityKey.trim();
  const current = getRosterSnapshot();
  const exists = current.favoriteSet.has(key);
  const nextFavorites = exists ? current.favorites.filter((item) => item !== key) : [...current.favorites, key];
  persistRoster([...current.owned], nextFavorites);
  return !exists;
}

export function exportRosterJson(): string {
  const current = getRosterSnapshot();
  const payload: StoredRosterPayload = {
    version: ROSTER_VERSION,
    owned: [...current.owned],
    favorites: [...current.favorites],
  };
  return JSON.stringify(payload, null, 2);
}

export function importRosterJson(rawJson: string): ImportRosterResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "invalid_json" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "invalid_schema" };
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== ROSTER_VERSION || !Array.isArray(record.owned) || !Array.isArray(record.favorites)) {
    return { ok: false, error: "invalid_schema" };
  }

  const owned = dedupeValidKeys(record.owned);
  const favorites = dedupeValidKeys(record.favorites);
  if (!owned || !favorites) {
    return { ok: false, error: "invalid_schema" };
  }

  persistRoster(owned, favorites);
  return { ok: true, ownedCount: owned.length, favoriteCount: favorites.length };
}

export function useUserRoster() {
  const snapshot = useSyncExternalStore(subscribeRoster, getRosterSnapshot, () => EMPTY_SNAPSHOT);

  const isOwned = useCallback(
    (identityKey: string | null | undefined): boolean =>
      Boolean(identityKey && snapshot.ownedSet.has(identityKey)),
    [snapshot.ownedSet]
  );

  const isFavorite = useCallback(
    (identityKey: string | null | undefined): boolean =>
      Boolean(identityKey && snapshot.favoriteSet.has(identityKey)),
    [snapshot.favoriteSet]
  );

  return {
    owned: snapshot.owned,
    favorites: snapshot.favorites,
    ownedSet: snapshot.ownedSet,
    favoriteSet: snapshot.favoriteSet,
    ownedCount: snapshot.owned.length,
    favoriteCount: snapshot.favorites.length,
    isOwned,
    isFavorite,
    toggleOwned: toggleRosterOwned,
    addOwnedBulk: addRosterOwnedBulk,
    toggleFavorite: toggleRosterFavorite,
    exportJson: exportRosterJson,
    importJson: importRosterJson,
  };
}
