import { describe, expect, it } from "vitest";
import { resolveCharacterIdentity } from "./characterIdentity";
import { ACTIVE_CATALOG_IDENTITIES, EXCLUDED_EMPTY_GENSHIN_CATALOG_IDS } from "./fixtures/identityCatalogSnapshot";

describe("ゲーム横断キャラクター識別", () => {
  it("HSRの銀狼Lv.999（1506）は基礎の銀狼へ統合せず、独立キャラクターとして解決する", () => {
    expect(resolveCharacterIdentity("hsr", "1506", "銀狼LV.999")).toMatchObject({
      key: "hsr:1506", displayName: "銀狼Lv.999", variantOf: null, resolved: true, resolution: "curated-id-map",
    });
  });

  it("原神の数値IDを確認済み名称へ解決し、数値表示を残さない", () => {
    expect(resolveCharacterIdentity("genshin", "10000125")).toMatchObject({
      key: "genshin:10000125", displayName: "コロンビーナ", resolved: true, resolution: "curated-id-map",
    });
  });

  it("未解決IDを既存キャラクター名へ推測置換しない", () => {
    expect(resolveCharacterIdentity("zzz", "999999")).toMatchObject({
      key: "zzz:999999", displayName: "未解決のキャラクター（ID 999999）", variantOf: null, resolved: false, resolution: "unresolved",
    });
  });

  it("公開静的カタログの全309件（第23バッチの確認済みID補完・第28バッチの zzz:1641・第30バッチの2名・第35バッチの2名を含む）をID・非数値名称・画像参照として検証する", () => {
    // 2026-09-11 に281→285件。hsr:1512 / hsr:1513 / zzz:1611 / zzz:1621 を追加（1513・1621 は実装前だが取得元に掲載済み）。
    // 2026-10-23 に zzz:1641 フィオニーを追加（288→299件）。
    // 2026-11-05 に第30バッチの genshin:10000136 / 10000137 を追加（299→301件）。
    // 2026-12-04 に第32バッチの zzz:1601 / zzz:1661 を追加（303→305件）。
    // 2026-12-17 に第34バッチの genshin:10000149 / 10000147 を追加（305→307件）。
    // 2026-12-23 に第35バッチの hsr:1514 / 1515 を追加（307→309件）。
    expect(ACTIVE_CATALOG_IDENTITIES).toHaveLength(309);
    for (const entry of ACTIVE_CATALOG_IDENTITIES) {
      const identity = resolveCharacterIdentity(entry.game, entry.sourceId, entry.providerName);
      expect(identity.key, `${entry.game}:${entry.sourceId}`).toBe(`${entry.game}:${entry.sourceId}`);
      expect(identity.resolved, `${entry.game}:${entry.sourceId}`).toBe(true);
      expect(identity.displayName, `${entry.game}:${entry.sourceId}`).not.toMatch(/^#?\d+$/);
      expect(identity.displayName, `${entry.game}:${entry.sourceId}`).not.toMatch(/^\{[A-Z_]+\}$/);
      expect(entry.portrait, `${entry.game}:${entry.sourceId}`).toMatch(/^(?:https:\/\/|\/)/);
    }
  });

  it("公開原神カタログの名称・画像を持たない内部6件はプレイアブル検証対象から明示除外する", () => {
    expect(EXCLUDED_EMPTY_GENSHIN_CATALOG_IDS).toEqual([
      "10000117", "10000118", "10000998", "10000999", "11000998", "11000999",
    ]);
  });
});
