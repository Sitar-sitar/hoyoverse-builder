import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { resetStaticIndexForTests } from "./enkaFallback";
import { resolveCharacterIdentity } from "./characterIdentity";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";

vi.mock("./db", () => ({ recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined) }));

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.31.0.1" } },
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

describe("第31バッチの図鑑とUID診断", () => {
  it.each([true, false])("MiHoMoで欠けたアッハをEnkaから補う（Enka成功=%s）", async (enkaAvailable) => {
    const uid = enkaAvailable ? "831000004" : "831000005";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) {
        return json({ player: { uid }, characters: [{ id: "1310", name: "ホタル",
          statistics: [{ field: "spd", name: "速度", value: 149 }] }] });
      }
      if (url.includes("/api/hsr/uid/")) {
        if (!enkaAvailable) return new Response(null, { status: 503 });
        return json({ detailInfo: { avatarDetailList: [
          { avatarId: 1310 }, { avatarId: 1511, level: 80, rank: 1 },
        ] } });
      }
      if (url.endsWith("character_promotions.json")) {
        return json({ "1511": { values: [{ hp: { base: 100 }, atk: { base: 100 },
          def: { base: 100 }, spd: { base: 163 } }] } });
      }
      if (url.endsWith("characters.json")) return json({ "1511": { name: "星神★アッハ" } });
      if (url.endsWith(".json")) return json({ fixture: {} });
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const result = await caller.build.lookup({ game: "hsr", uid });
    expect(result.dataSource).toBe("MiHoMo");
    expect(result.characters.map(character => character.id)).toEqual(enkaAvailable ? ["1310", "1511"] : ["1310"]);
    if (enkaAvailable) {
      expect(result.characters[1]).toMatchObject({
        dataSource: "Enka", level: 80, rank: 1, statsStatus: "final",
        comparisons: [{ key: "speed", current: 163 }],
      });
    } else {
      // 補完の失敗は MiHoMo の結果を 60 秒だけキャッシュする（設計 §4.1）。
      expect(Date.parse(result.cacheExpiresAt) - Date.parse(result.fetchedAt)).toBe(60_000);
    }
  });

  // 設計: docs/修正設計書_外部コードレビュー対応3件_2026-12-13.md §7.2 #1
  function stubAhaMissingEnkaDown(uid: string, mihomoCharacters: unknown[]) {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) return json({ player: { uid }, characters: mihomoCharacters });
      if (url.includes("/api/hsr/uid/")) return new Response(null, { status: 503 });
      if (url.endsWith("characters.json")) return json({ "1511": { name: "星神★アッハ" } });
      if (url.endsWith(".json")) return json({ fixture: {} });
      throw new Error(`Unexpected fixture request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const count = (part: string) => fetchMock.mock.calls.filter(([input]) => String(input).includes(part)).length;
    return { mihomoCalls: () => count("api.mihomo.me"), enkaCalls: () => count("/api/hsr/uid/") };
  }

  describe("Enka補完の失敗時は60秒だけキャッシュする", () => {
    afterEach(() => { vi.useRealTimers(); });

    it("60秒以内の再照会は外部APIへ届かず、60秒後は再び両方を呼ぶ", async () => {
      const uid = "831000006";
      const calls = stubAhaMissingEnkaDown(uid, [{ id: "1310", name: "ホタル", statistics: [{ field: "spd", name: "速度", value: 149 }] }]);
      const start = Date.now();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(start);

      const first = await caller.build.lookup({ game: "hsr", uid });
      expect(first.dataSource).toBe("MiHoMo");
      expect(first.characters.map(character => character.id)).toEqual(["1310"]);
      expect(Date.parse(first.cacheExpiresAt) - Date.parse(first.fetchedAt)).toBe(60_000);
      expect([calls.mihomoCalls(), calls.enkaCalls()]).toEqual([1, 1]);

      vi.setSystemTime(start + 30_000);
      const second = await caller.build.lookup({ game: "hsr", uid });
      expect(second.cached).toBe(true);
      expect([calls.mihomoCalls(), calls.enkaCalls()]).toEqual([1, 1]);

      vi.setSystemTime(start + 61_000);
      const third = await caller.build.lookup({ game: "hsr", uid });
      expect(third.cached).toBe(false);
      expect([calls.mihomoCalls(), calls.enkaCalls()]).toEqual([2, 2]);
    });

    it("最終値が欠けたキャラがいる場合は補完の失敗と重なってもキャッシュしない", async () => {
      const uid = "831000007";
      const calls = stubAhaMissingEnkaDown(uid, [
        { id: "1310", name: "ホタル", statistics: [{ field: "spd", name: "速度", value: 149 }] },
        { id: "1224", name: "欠け", properties: [{ field: "spd", name: "速度", value: 34, display: "34", percent: false }] },
      ]);
      const first = await caller.build.lookup({ game: "hsr", uid });
      expect(first.dataSource).toBe("MiHoMo");
      expect(first.characters.some(character => character.statsStatus === "unavailable")).toBe(true);
      expect(first.cacheExpiresAt).toBe(first.fetchedAt);
      await caller.build.lookup({ game: "hsr", uid });
      expect(calls.mihomoCalls()).toBe(2);
    });
  });

  it.each(["MiHoMo", "Enka"] as const)("星神★アッハの%s経路で公開値と個別ガイドを返す", async (provider) => {
    const uid = provider === "MiHoMo" ? "831000001" : "831000002";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.mihomo.me")) {
        if (provider === "Enka") return new Response(null, { status: 503 });
        return json({
          player: { uid },
          characters: [{ id: "1511", rank: 2, name: "Aeon ★ Aha",
            path: { name: "愉悦" }, element: { name: "量子" },
            statistics: [{ field: "spd", name: "速度", value: 149 }] }],
        });
      }
      if (url.includes("/api/hsr/uid/")) {
        return json({ uid, detailInfo: { avatarDetailList: [{ avatarId: 1511, rank: 2 }] } });
      }
      if (url.endsWith(".json")) return json({});
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "hsr", uid });
    const reference = await caller.build.reference({ game: "hsr", name: "星神★アッハ" });
    expect(character?.identity?.key).toBe("hsr:1511");
    expect(character?.element).toBe("量子");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.comparisons).toMatchObject([{
      key: "speed", current: provider === "MiHoMo" ? 149 : null,
      targets: { 厳選: 166, 目標: 150, 妥協: 125 },
    }]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options[0]?.members.map(member => member.name.ja))
      .toEqual(["星神★アッハ", "銀狼Lv.999", "爻光", "パール"]);
  });

  it("セヴェリアンは風・強攻のガイドを返し、音動機条件付き目標を比較表に流さない", async () => {
    const uid = "131000003";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith(".json")) return json({});
      if (url.includes("/api/zzz/uid/")) return json({ uid, PlayerInfo: { ShowcaseDetail: {
        AvatarList: [{ Id: 1631, Level: 60, TalentLevel: 2, EquippedList: [] }],
      } } });
      throw new Error(`Unexpected fixture request: ${url}`);
    }));

    const { characters: [character] } = await caller.build.lookup({ game: "zzz", uid });
    const reference = await caller.build.reference({ game: "zzz", name: "セヴェリアン" });
    expect(character?.identity?.key).toBe("zzz:1631");
    expect(character?.portrait).toContain("IconRole1631.png");
    expect(character?.element).toBe("風");
    expect(character?.path).toBe("強攻");
    expect(character?.guide).toEqual(reference.guide);
    expect(character?.guide.targetContext).toContain("80.2%");
    expect(character?.comparisons).toEqual([]);
    expect(character?.constellations?.effects.map(effect => effect.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(character?.constellations?.activeTargetChanges).toEqual([]);
    expect(character?.partyRecommendations).toEqual(reference.partyRecommendations);
    expect(reference.partyRecommendations.options.map(team => team.members.length)).toEqual([3, 3, 3]);
  });

  it("同名の別IDを新キャラとして扱わず、編成の採否を記録する", () => {
    expect(resolveCharacterIdentity("hsr", "99999", "星神★アッハ").resolved).toBe(false);
    expect(resolveCharacterIdentity("zzz", "99999", "セヴェリアン").resolved).toBe(false);
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
