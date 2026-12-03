import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { resetStaticIndexForTests } from "./enkaFallback";
import { resolveCharacterIdentity } from "./characterIdentity";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";

vi.mock("./db", () => ({ recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined) }));

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.32.0.1" } },
  res: { setHeader: vi.fn() },
  user: null,
} as unknown as TrpcContext);

function json(value: unknown) {
  return new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetStaticIndexForTests();
});

describe("第32バッチの図鑑とUID診断", () => {
  it("サンブリンガーは燎源・鋭御のガイドを返し、出典が割れた数値を比較表に流さない", async () => {
    const uid = "132000001";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith(".json")) return json({});
      if (url.includes("/api/zzz/uid/")) return json({ uid, PlayerInfo: { ShowcaseDetail: {
        AvatarList: [{ Id: 1601, Level: 60, TalentLevel: 2, EquippedList: [] }],
      } } });
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "zzz", uid });
    const reference = await caller.build.reference({ game: "zzz", name: "サンブリンガー" });
    expect(character?.identity?.key).toBe("zzz:1601");
    expect(character?.portrait).toContain("IconRole1601.png");
    expect(character?.element).toBe("燎源 / 炎");
    expect(character?.path).toBe("鋭御");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.targetContext).toContain("128.9%");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.members.length)).toEqual([3, 3, 3]);
  });

  it("ロビンはエーテル・防護のガイドを返し、開幕最大HPの目安だけを示す", async () => {
    const uid = "132000002";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith(".json")) return json({});
      if (url.includes("/api/zzz/uid/")) return json({ uid, PlayerInfo: { ShowcaseDetail: {
        AvatarList: [{ Id: 1661, Level: 60, TalentLevel: 1, EquippedList: [] }],
      } } });
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "zzz", uid });
    const reference = await caller.build.reference({ game: "zzz", name: "ロビン" });
    expect(character?.identity?.key).toBe("zzz:1661");
    expect(character?.portrait).toContain("IconRole1661.png");
    expect(character?.element).toBe("エーテル");
    expect(character?.path).toBe("防護");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.targetContext).toContain("26000");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.members.length)).toEqual([3, 3, 3]);
  });

  it("同名の別IDを新キャラとして扱わず、編成の採否を記録する", () => {
    expect(resolveCharacterIdentity("zzz", "99999", "サンブリンガー").resolved).toBe(false);
    expect(resolveCharacterIdentity("zzz", "99999", "ロビン").resolved).toBe(false);
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
