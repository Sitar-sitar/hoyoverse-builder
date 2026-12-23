import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { resetStaticIndexForTests } from "./enkaFallback";
import { resolveCharacterIdentity } from "./characterIdentity";
import { resolvePartyMember } from "./partyMemberAliases";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";

vi.mock("./db", () => ({ recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined) }));

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.35.0.1" } },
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

describe("第35バッチ（HSR Ver.4.8 エレン・アストラ・ヤオ）の図鑑とUID診断", () => {
  it("確認済みIDで独立キャラクターとして解決し、パーティ別名解決がカタログ名へ一致する", () => {
    expect(resolveCharacterIdentity("hsr", "1514", "エレン")).toMatchObject({ key: "hsr:1514", displayName: "エレン", variantOf: null, resolved: true });
    expect(resolveCharacterIdentity("hsr", "1515", "アストラ・ヤオ")).toMatchObject({ key: "hsr:1515", displayName: "アストラ・ヤオ", variantOf: null, resolved: true });
    expect(resolvePartyMember("hsr", "エレン")).toEqual({ kind: "catalog", canonical: "エレン" });
    expect(resolvePartyMember("hsr", "アストラ・ヤオ")).toEqual({ kind: "catalog", canonical: "アストラ・ヤオ" });
  });

  it("エレン（hsr:1514）のUID診断と図鑑が同じ個別ガイド・星魂6段・共有編成2案を返す", async () => {
    const uid = "135000001";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) {
        return json({ player: { uid }, characters: [{ id: "1514", rank: 1, name: "エレン",
          path: { name: "壊滅" }, element: { name: "氷" },
          statistics: [{ field: "spd", name: "速度", value: 134 }] }] });
      }
      if (url.endsWith(".json")) return json({});
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "hsr", uid });
    const reference = await caller.build.reference({ game: "hsr", name: "エレン" });
    expect(character?.identity).toMatchObject({ key: "hsr:1514", variantOf: null });
    expect(character?.element).toBe("氷");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.relicSet).toContain("禁断の果実を貪る異端者");
    expect(character?.guide.planarSet).toContain("星々の競技場");
    expect(character?.guide.targetContext).toContain("雨の日はシフトに入れないで");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.effects[0]?.name.ja).toBe("気持ちは準備万端");
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.members.map(member => member.name.ja))).toEqual([
      ["エレン", "アストラ・ヤオ", "ロビン・夏空の歌", "フォフォ"],
      ["エレン", "アストラ・ヤオ", "千冶・刃", "フォフォ"],
    ]);
  });

  it("アストラ・ヤオ（hsr:1515）のUID診断と図鑑が同じ個別ガイド・星魂6段・共有編成3案を返す", async () => {
    const uid = "135000002";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) {
        return json({ player: { uid }, characters: [{ id: "1515", rank: 2, name: "アストラ・ヤオ",
          path: { name: "調和" }, element: { name: "量子" },
          statistics: [{ field: "spd", name: "速度", value: 144 }] }] });
      }
      if (url.endsWith(".json")) return json({});
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "hsr", uid });
    const reference = await caller.build.reference({ game: "hsr", name: "アストラ・ヤオ" });
    expect(character?.identity).toMatchObject({ key: "hsr:1515", variantOf: null });
    expect(character?.element).toBe("量子");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.relicSet).toContain("禁断の果実を貪る異端者");
    expect(character?.guide.planarSet).toContain("海に沈んだルサカ");
    expect(character?.guide.targetContext).toContain("彼女のように耀いて");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.effects[0]?.name.ja).toBe("星々を鼓動させるビート");
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.id)).toEqual([
      "team-hsr-エレン-b35-1@アストラ・ヤオ",
      "team-hsr-アストラ・ヤオ-b35-1",
      "team-hsr-アストラ・ヤオ-b35-2",
    ]);
  });

  it("ZZZのエレン・アストラとデータが混線せず、共有編成の採否に漏れが無い", async () => {
    const hsrEllen = await caller.build.reference({ game: "hsr", name: "エレン" });
    const zzzEllen = await caller.build.reference({ game: "zzz", name: "エレン" });
    const hsrAstra = await caller.build.reference({ game: "hsr", name: "アストラ・ヤオ" });
    const zzzAstra = await caller.build.reference({ game: "zzz", name: "アストラ" });
    expect(hsrEllen.guide.headline).not.toBe(zzzEllen.guide.headline);
    expect(hsrAstra.guide.headline).not.toBe(zzzAstra.guide.headline);
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
