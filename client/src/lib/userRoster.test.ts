// @vitest-environment jsdom
import {
  ROSTER_STORAGE_KEY,
  addRosterOwnedBulk,
  exportRosterJson,
  getRosterSnapshot,
  importRosterJson,
  toggleRosterFavorite,
  toggleRosterOwned,
  useUserRoster,
} from "./userRoster";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

afterEach(cleanup);

beforeEach(() => {
  window.localStorage.clear();
});

describe("userRoster (§4.2)", () => {
  it("getRosterSnapshot は変更が無ければ同一参照を返し、無限ループを防ぐ", () => {
    const first = getRosterSnapshot();
    const second = getRosterSnapshot();
    expect(first).toBe(second);

    toggleRosterOwned("hsr:1310");
    const third = getRosterSnapshot();
    expect(third).not.toBe(first);
    expect(third.owned).toEqual(["hsr:1310"]);
    const fourth = getRosterSnapshot();
    expect(fourth).toBe(third);
  });

  it("useUserRoster で所持・お気に入り・一括追加・JSONバックアップと不正入力拒否ができる", () => {
    const { result } = renderHook(() => useUserRoster());
    expect(result.current.ownedCount).toBe(0);

    act(() => {
      result.current.toggleOwned("hsr:1310");
      result.current.toggleFavorite("genshin:10000089");
    });

    expect(result.current.isOwned("hsr:1310")).toBe(true);
    expect(result.current.isFavorite("genshin:10000089")).toBe(true);
    expect(window.localStorage.getItem(ROSTER_STORAGE_KEY)).toContain("hsr:1310");

    let added = 0;
    act(() => {
      added = result.current.addOwnedBulk(["hsr:1310", "zzz:1091", "invalid-key"]);
    });
    expect(added).toBe(1);
    expect(result.current.ownedCount).toBe(2);

    const exported = exportRosterJson();
    window.localStorage.clear();
    expect(getRosterSnapshot().ownedCount).toBe(undefined);
    expect(getRosterSnapshot().owned).toEqual([]);

    expect(importRosterJson("{not json")).toEqual({ ok: false, error: "invalid_json" });
    expect(importRosterJson(JSON.stringify({ version: 2, owned: [], favorites: [] }))).toEqual({
      ok: false,
      error: "invalid_schema",
    });
    expect(importRosterJson(JSON.stringify({ version: 1, owned: ["bad"], favorites: [] }))).toEqual({
      ok: false,
      error: "invalid_schema",
    });

    const imported = importRosterJson(exported);
    expect(imported).toEqual({ ok: true, ownedCount: 2, favoriteCount: 1 });
    expect(getRosterSnapshot().owned).toEqual(["hsr:1310", "zzz:1091"]);
    expect(getRosterSnapshot().favorites).toEqual(["genshin:10000089"]);
  });
});
