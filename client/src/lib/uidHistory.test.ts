import { describe, expect, it } from "vitest";
import {
  loadLastUid,
  loadUidHistory,
  removeUidHistoryEntry,
  restoreUidHistoryEntry,
  saveLastUid,
  updateUidLabel,
} from "./uidHistory";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("UID history v2", () => {
  it("stores the latest UID separately for each game", () => {
    const storage = createStorage();
    saveLastUid("hsr", "800000003", storage, 100);
    saveLastUid("genshin", "800000004", storage, 200);
    saveLastUid("zzz", "1300000001", storage, 300);

    expect(loadLastUid("hsr", storage)).toBe("800000003");
    expect(loadLastUid("genshin", storage)).toBe("800000004");
    expect(loadLastUid("zzz", storage)).toBe("1300000001");
  });

  it("ignores malformed or wrong-length UIDs", () => {
    const storage = createStorage();
    saveLastUid("zzz", "1234", storage);
    expect(loadLastUid("zzz", storage)).toBe("");
    storage.setItem("stellar-atelier.uid-history.v2", '{"zzz":[{"uid":"invalid","updatedAt":1}]}');
    expect(loadLastUid("zzz", storage)).toBe("");
  });

  it("migrates non-destructively from v1 with updatedAt=0 and preserves v1", () => {
    const storage = createStorage();
    storage.setItem(
      "stellar-atelier.uid-history.v1",
      JSON.stringify({ hsr: "800000001", genshin: "800000002", zzz: "invalid" }),
    );

    expect(loadUidHistory("hsr", storage)).toEqual([{ uid: "800000001", updatedAt: 0 }]);
    expect(loadUidHistory("genshin", storage)).toEqual([{ uid: "800000002", updatedAt: 0 }]);
    expect(loadUidHistory("zzz", storage)).toEqual([]);
    // v1 key remains untouched
    expect(storage.getItem("stellar-atelier.uid-history.v1")).toContain("800000001");

    saveLastUid("hsr", "800000009", storage, 500);
    expect(loadUidHistory("hsr", storage)).toEqual([
      { uid: "800000009", updatedAt: 500 },
      { uid: "800000001", updatedAt: 0 },
    ]);
    expect(loadUidHistory("genshin", storage)).toEqual([{ uid: "800000002", updatedAt: 0 }]);
    expect(storage.getItem("stellar-atelier.uid-history.v1")).toContain("800000001");
  });

  it("caps history at 5 entries per game sorted by most recent and preserves labels on re-save", () => {
    const storage = createStorage();
    for (let i = 1; i <= 6; i += 1) {
      saveLastUid("hsr", `80000000${i}`, storage, i * 10);
    }
    expect(loadUidHistory("hsr", storage).map((e) => e.uid)).toEqual([
      "800000006",
      "800000005",
      "800000004",
      "800000003",
      "800000002",
    ]);

    updateUidLabel("hsr", "800000004", "  メインアカウントとても長いラベルテスト123456  ", storage);
    expect(loadUidHistory("hsr", storage).find((e) => e.uid === "800000004")?.label).toBe(
      "メインアカウントとても長いラベルテスト1",
    );

    // Re-saving same UID moves it to top and keeps its label
    saveLastUid("hsr", "800000004", storage, 999);
    const updated = loadUidHistory("hsr", storage);
    expect(updated[0]).toEqual({
      uid: "800000004",
      label: "メインアカウントとても長いラベルテスト1",
      updatedAt: 999,
    });
    // Ensure no nickname field exists anywhere
    expect(JSON.stringify(updated)).not.toContain("nickname");
  });

  it("removes and restores an entry cleanly", () => {
    const storage = createStorage();
    saveLastUid("hsr", "800000001", storage, 10);
    saveLastUid("hsr", "800000002", storage, 20);
    updateUidLabel("hsr", "800000002", "Sub", storage);

    const { entries, removed, previousIndex } = removeUidHistoryEntry("hsr", "800000002", storage);
    expect(entries).toEqual([{ uid: "800000001", updatedAt: 10 }]);
    expect(removed).toEqual({ uid: "800000002", label: "Sub", updatedAt: 20 });
    expect(previousIndex).toBe(0);

    const restored = restoreUidHistoryEntry("hsr", removed!, previousIndex, storage);
    expect(restored).toEqual([
      { uid: "800000002", label: "Sub", updatedAt: 20 },
      { uid: "800000001", updatedAt: 10 },
    ]);
  });
});
