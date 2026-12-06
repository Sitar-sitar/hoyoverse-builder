import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { resetStaticIndexForTests } from "./enkaFallback";
import { resolveCharacterIdentity } from "./characterIdentity";
import { resolvePartyMember } from "./partyMemberAliases";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";

vi.mock("./db", () => ({ recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined) }));

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.33.0.1" } },
  res: { setHeader: vi.fn() },
  user: null,
} as unknown as TrpcContext);

function json(value: unknown) {
  return new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetStaticIndexForTests();
});

describe("第33バッチ（銀狼Lv.999）の図鑑とUID診断", () => {
  it("1506は基礎の銀狼の派生ではなく独立キャラクターとして解決し、大文字小文字の表記ゆれを同じカタログ名へ寄せる", () => {
    expect(resolveCharacterIdentity("hsr", "1506", "銀狼LV.999")).toMatchObject({ key: "hsr:1506", displayName: "銀狼Lv.999", variantOf: null, resolved: true });
    expect(resolveCharacterIdentity("hsr", "1006", "銀狼")).toMatchObject({ key: "hsr:1006", variantOf: null });
    expect(resolvePartyMember("hsr", "銀狼LV.999")).toEqual({ kind: "catalog", canonical: "銀狼Lv.999" });
    expect(resolvePartyMember("hsr", "銀狼Lv.999")).toEqual({ kind: "catalog", canonical: "銀狼Lv.999" });
  });

  it("UID診断と図鑑が同じ個別ガイド・凸・編成を返し、出典が割れた数値を比較表に流さない", async () => {
    const uid = "133000001";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) {
        return json({ player: { uid }, characters: [{ id: "1506", rank: 2, name: "銀狼LV.999",
          path: { name: "愉悦" }, element: { name: "虚数" },
          statistics: [{ field: "spd", name: "速度", value: 171 }] }] });
      }
      if (url.endsWith(".json")) return json({});
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "hsr", uid });
    const reference = await caller.build.reference({ game: "hsr", name: "銀狼Lv.999" });
    expect(character?.identity).toMatchObject({ key: "hsr:1506", variantOf: null });
    expect(character?.element).toBe("虚数");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.relicSet).toContain("功績輝く魔法少女");
    expect(character?.guide.planarSet).toBe("ステージゼロ：パンクロード ×2");
    expect(character?.guide.targetContext).toContain("速度160以上");
    expect(character?.guide.targetContext).not.toContain("銀狼専用");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.members.map(member => member.name.ja))).toEqual([
      ["銀狼Lv.999", "星神★アッハ", "爻光", "パール"],
      ["銀狼Lv.999", "緋英", "爻光", "パール"],
      ["銀狼Lv.999", "パール", "火花", "爻光"],
    ]);
  });

  it("基礎の銀狼は従来どおり銀狼専用のガイドを返し、銀狼Lv.999のデータを混ぜない", async () => {
    const base = await caller.build.reference({ game: "hsr", name: "銀狼" });
    const independent = await caller.build.reference({ game: "hsr", name: "銀狼Lv.999" });
    expect(base.guide.headline).not.toBe(independent.guide.headline);
    expect(base.constellations.effects[0]?.name).not.toEqual(independent.constellations.effects[0]?.name);
    expect(base.partyRecommendations.options.some(team => team.id.includes("b33"))).toBe(false);
  });

  it("編成の採否に漏れが無い", () => {
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
