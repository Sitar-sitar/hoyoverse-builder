import { describe, expect, it } from "vitest";
import { guideUpdateHistory } from "./guideUpdateHistory";
import { CHARACTER_GUIDE_METADATA } from "./characterGuideMetadata";
import {
  englishFindings, englishWords, equipmentNameFindings, genericRoleCounts, hasMechanicalId, isAttackerRole, isNonAttacker,
  planarSetFindings, planarSetProblem, ratchetDiff, roleContradictionFindings, unknownEquipmentNames,
} from "./contentQualityRules";
import { GENERIC_ROLE_LIMITS, KNOWN_ENGLISH_FINDINGS, KNOWN_PLANAR_SET_FINDINGS, KNOWN_ROLE_CONTRADICTIONS } from "./contentQualityBaseline";
import { GENERIC_ROLE_LABELS } from "./parties/linkStatus";

describe("データ品質ルールの単体テスト（不正な入力を検出できる）", () => {
  it("造語・英語名・旧誤記の装備名を検出し、公式名は通す", () => {
    expect(unknownEquipmentNames("鉄騎の執行者 ×4 / 劫火と灯鋒 ×2")).toEqual(["鉄騎の執行者", "劫火と灯鋒"]);
    expect(unknownEquipmentNames("Dawn's Bloom ×2 / スイング・ジャズ ×2")).toEqual(["Dawn's Bloom", "スイング・ジャズ"]);
    expect(unknownEquipmentNames("蝗害を一掃せし鉄騎 ×4 / 劫火と蓮灯の鋳煉宮 ×2")).toEqual([]);
    expect(unknownEquipmentNames("ステージゼロ：パンクロード ×2")).toEqual([]);
  });

  it("英単語と内部IDを検出し、許可略語・凸表記・出典名は通す", () => {
    expect(englishWords("Aftershock を狙う")).toEqual(["Aftershock"]);
    expect(englishWords("SPD 134 と CRIT を整える。E1 / C6 / M3。GameWith 参照。Dr.レイシオ")).toEqual([]);
    expect(hasMechanicalId("hsr:1215 の sourceId")).toBe(true);
    expect(hasMechanicalId("速度を整える。")).toBe(false);
  });

  it("HSR の planarSet はオーナメント名だけを許し、光円錐名・メインステ・×4 の混入を検出する", () => {
    expect(planarSetProblem("hsr", "神の刹那の愉悦 ×2 / 盗賊公国タリア ×2")).toBeNull();
    expect(planarSetProblem("hsr", "盗賊公国タリア ×2（超撃破型）")).toBeNull();
    expect(planarSetProblem("hsr", "神の刹那の愉悦 ×2。光円錐は「はじめの「アッハ」が響く時」。")).not.toBeNull();
    expect(planarSetProblem("hsr", "蝗害を一掃せし鉄騎 ×4")).not.toBeNull();
    expect(planarSetProblem("hsr", "攻撃力%")).not.toBeNull();
  });

  it("GI/ZZZ の planarSet はメイン能力値の列挙・武器注記の混入を検出し、「2セット候補：」形式は公式セット名だけを許す", () => {
    expect(planarSetProblem("zzz", "2セット候補：ウッドペッカー・エレクトロ ×2 / 折枝の刀歌 ×2")).toBeNull();
    expect(planarSetProblem("zzz", "代替：ケイオス・ジャズ ×4 / 「パエトーン」の歌 ×2")).toBeNull(); // 方針欄の代替セット
    expect(planarSetProblem("genshin", "武器・編成・元素反応に合わせてサブステータスを調整")).toBeNull();
    expect(planarSetProblem("zzz", "攻撃力%・会心率")).not.toBeNull();
    expect(planarSetProblem("zzz", "異常掌握・貫通率または物理属性ダメージ・異常マスタリー")).not.toBeNull();
    expect(planarSetProblem("genshin", "白銀の湖を舞う翼。代替は導炎の源。会心系＞攻撃力")).not.toBeNull();
    expect(planarSetProblem("zzz", "2セット候補：Dawn's Bloom ×2")).not.toBeNull();
  });

  it("非アタッカーの `主力` 系ロールを矛盾として判定する", () => {
    expect(isAttackerRole("主力・副火力")).toBe(true);
    expect(isAttackerRole("主力")).toBe(true);
    expect(isAttackerRole("SP供給・速度/攻撃支援")).toBe(false);
    expect(isNonAttacker("hsr", "寒鴉")).toBe(true); // 運命: Shaman
    expect(isNonAttacker("zzz", "ベン")).toBe(true); // 職能: Defense（許可側 Attack/Anomaly/Rupture 以外）
    expect(isNonAttacker("hsr", "アグライア")).toBe(false); // Memory だがメインアタッカー
    expect(isNonAttacker("zzz", "星見雅")).toBe(false);
  });

  it("既知の違反との突き合わせで、新規と解消済みを区別する", () => {
    expect(ratchetDiff([{ key: "a", detail: "x" }, { key: "b", detail: "y" }], ["a", "c"])).toEqual({ added: ["b — y"], resolved: ["c"] });
  });
});

describe("データ品質ゲート（全274キャラの実データ）", () => {
  it("遺物・HSR オーナメントのセット名はすべて公式装備名マスタに存在する（ガイド本文・UID照会と同じ解決口）", () => {
    expect(equipmentNameFindings()).toEqual([]);
  });

  it("日本語本文の英単語・内部IDは既知の一覧から増えない（Phase C で 0 へ）", () => {
    const diff = ratchetDiff(englishFindings(), KNOWN_ENGLISH_FINDINGS);
    expect(diff.added, "新規の英語・内部ID混入").toEqual([]);
    expect(diff.resolved, "解消済み。contentQualityBaseline.ts の KNOWN_ENGLISH_FINDINGS から外す").toEqual([]);
  });

  it("planarSet の項目ずれは既知の一覧から増えない（Phase C で 0 へ）", () => {
    const diff = ratchetDiff(planarSetFindings(), KNOWN_PLANAR_SET_FINDINGS);
    expect(diff.added, "新規の planarSet 項目ずれ").toEqual([]);
    expect(diff.resolved, "解消済み。KNOWN_PLANAR_SET_FINDINGS から外す").toEqual([]);
  });

  it("非アタッカーに `主力` 系ロールを付けた編成は既知の一覧から増えない", () => {
    const diff = ratchetDiff(roleContradictionFindings(), KNOWN_ROLE_CONTRADICTIONS);
    expect(diff.added, "新規の役割矛盾").toEqual([]);
    expect(diff.resolved, "解消済み。KNOWN_ROLE_CONTRADICTIONS から外す").toEqual([]);
    // Phase B で是正した10名＋アグライアは再発させない。
    for (const key of ["hsr:寒鴉", "hsr:アグライア", "genshin:オロルン", "genshin:コレイ", "zzz:クレタ", "zzz:ニコ", "zzz:ノルムー", "zzz:プルクラ", "zzz:ベン", "zzz:橘福福", "zzz:南宮羽"]) {
      expect(KNOWN_ROLE_CONTRADICTIONS).not.toContain(key);
    }
  });

  it("汎用ロール文言の残存数は上限を超えない（減る方向にだけ更新できるラチェット）", () => {
    const counts = genericRoleCounts();
    expect([...GENERIC_ROLE_LABELS].sort()).toEqual(Object.keys(GENERIC_ROLE_LIMITS).sort());
    for (const [label, limit] of Object.entries(GENERIC_ROLE_LIMITS)) {
      expect(counts[label], `「${label}」が増えた。新規の編成では具体的な役割を書く`).toBeLessThanOrEqual(limit);
      expect(counts[label], `「${label}」が減った。GENERIC_ROLE_LIMITS を ${counts[label]} へ下げる`).toBe(limit);
    }
  });

  it("履歴の最終更新日は全キャラメタデータ（PT連動記録を含む）の最大更新日以上で、一覧取得日とは別に持つ", () => {
    const history = guideUpdateHistory();
    const metadataMax = Object.values(CHARACTER_GUIDE_METADATA).flatMap((byName) => Object.values(byName)).reduce((max, record) => (record.updatedAt > max ? record.updatedAt : max), "");
    expect(history.latestUpdatedAt >= metadataMax).toBe(true);
    expect(history.currentBaseline).toBe("2026-08-18");
    expect(history.latestUpdatedAt).toBe(history.characters.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), ""));
  });
});
