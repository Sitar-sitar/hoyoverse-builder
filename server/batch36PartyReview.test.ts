import { describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { linkRecordsFor } from "./parties/linkRecords";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";

vi.mock("./db", () => ({ recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined) }));

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.36.0.1" } },
  res: { setHeader: vi.fn() },
  user: null,
} as unknown as TrpcContext);

describe("第36バッチ（銀狼Lv.999最新化・3ゲーム推奨編成見直し）の回帰テスト", () => {
  it("銀狼Lv.999の星魂6凸追記・代替光円錐・更新日が図鑑に反映され、数値目標は割れたまま比較表へ流さない", async () => {
    const reference = await caller.build.reference({ game: "hsr", name: "銀狼Lv.999" });
    expect(reference.guide.dataAsOf).toBe("2026-12-30");
    expect(reference.guide.updatedAt).toBe("2026-12-31");
    expect(reference.guide.targets).toEqual([]);
    expect(reference.guide.targetContext).toContain("Game8（2026-12-30更新）");
    expect(reference.guide.targetContext).toContain("GameWith（2026-12-25更新）");
    expect(reference.guide.targetContext).toContain("みんなで一緒に未来へ");
    expect(reference.constellations.effects[5]?.description.ja).toContain("代わりにその属性耐性-20%");
  });

  it("3ゲームの連動更新対象6名の表示編成と更新履歴が一致する", async () => {
    const cases: Array<{ game: "hsr" | "genshin" | "zzz"; name: string; expectedIds: string[]; addedCount: number }> = [
      { game: "hsr", name: "爻光", expectedIds: ["team-hsr-星神★アッハ-b31-1", "team-hsr-パール-b24-2", "team-hsr-パール-b24-1"], addedCount: 1 },
      { game: "hsr", name: "パール", expectedIds: ["team-hsr-星神★アッハ-b31-1", "team-hsr-パール-b24-1", "team-hsr-パール-b24-2"], addedCount: 1 },
      { game: "hsr", name: "緋英", expectedIds: ["team-hsr-パール-b24-2", "team-hsr-銀狼Lv.999-b33-1"], addedCount: 1 },
      { game: "genshin", name: "オデット", expectedIds: ["team-genshin-サンドローネ-b29-1", "team-genshin-アリョーシャ-b29-1", "team-genshin-アナスターシャ-b34-2"], addedCount: 1 },
      { game: "genshin", name: "ヴェスナ", expectedIds: ["team-genshin-アナスターシャ-b34-2", "curated-genshin-ヴェスナ-1", "curated-genshin-ヴェスナ-2"], addedCount: 1 },
      { game: "zzz", name: "ロビン", expectedIds: ["team-zzz-サンブリンガー-b32-1", "team-zzz-ロビン-b32-2", "team-zzz-サンブリンガー-b32-2"], addedCount: 2 },
    ];

    for (const item of cases) {
      const reference = await caller.build.reference({ game: item.game, name: item.name });
      expect(reference.partyRecommendations.options.map((opt) => opt.id.split("@")[0])).toEqual(item.expectedIds);
      const b36 = linkRecordsFor(item.game, item.name).find((entry) => entry.record.batch === 36);
      expect(b36).toBeDefined();
      expect(b36?.record.added).toHaveLength(item.addedCount);
    }
  });

  it("更新履歴（/updates）に2026-12-31のサイト更新が含まれ、編成連動ゲートに漏れが無い", async () => {
    const history = await caller.build.guideHistory();
    expect(history.siteEvents[0]?.title).toContain("銀狼Lv.999");
    expect(history.siteEvents[0]?.date).toBe("2026-12-31T10:30:00+09:00");
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
