import { describe, expect, it } from "vitest";
import { canonicalSources } from "../../content/catalog";
import { ALL_EQUIPMENT_NAMES, EQUIPMENT_NAME_MASTER, EQUIPMENT_NAME_SOURCES } from "../../content/equipmentNames";
import { setNames } from "../contentQualityRules";

describe("公式装備名マスタ", () => {
  it("出典と基準日を持ち、ゲームごとに重複のない名前が登録されている", () => {
    expect(EQUIPMENT_NAME_SOURCES.map((source) => source.game).sort()).toEqual(["genshin", "hsr", "zzz"]);
    for (const source of EQUIPMENT_NAME_SOURCES) expect(source.url).toMatch(/^https:\/\//);
    const all = [
      ...EQUIPMENT_NAME_MASTER.hsr.relic, ...EQUIPMENT_NAME_MASTER.hsr.ornament,
      ...EQUIPMENT_NAME_MASTER.zzz, ...EQUIPMENT_NAME_MASTER.genshin,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it("誤記・造語・英語名として修正した旧名称がマスタに混入していない", () => {
    for (const bad of ["鉄騎の執行者", "劫火と灯鋒", "パエトーンの歌", "スイング・ジャズ", "シャイニング・アリア", "Dawn's Bloom"]) {
      expect(ALL_EQUIPMENT_NAMES.has(bad)).toBe(false);
    }
  });

  it("ガイド本文の装備セット名はすべてマスタに存在する（誤記・造語・英語残存・表記ゆれの再発防止）", () => {
    const unknown = new Map<string, string[]>();
    let checked = 0;
    for (const source of canonicalSources) {
      for (const name of setNames(source.ja)) {
        checked += 1;
        if (!ALL_EQUIPMENT_NAMES.has(name)) unknown.set(name, [...(unknown.get(name) ?? []), source.id]);
      }
    }
    expect(checked).toBeGreaterThan(500); // 抽出ロジックが空振りして常に成功する状態を防ぐ
    expect([...unknown].map(([name, ids]) => `${name} (${ids.slice(0, 2).join(", ")})`)).toEqual([]);
  });
});
