import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
vi.mock("./db", () => ({
  recordLookupAnalyticsEvent: vi.fn().mockResolvedValue(undefined),
}));
import { appRouter } from "./routers";
import { BATCH34_CHARACTER_METADATA } from "../content/characterBatch34";
import {
  normalizeGenshinPayload,
  genshinGuide,
} from "./gameProviders";
import { constellationProfileFor } from "./characterConstellations";
import { resolveCharacterIdentity } from "./characterIdentity";
import { teamStoreIssues, uncoveredLinks } from "./parties/linkStatus";
import { characterUpdateLedger } from "./characterUpdateLedger";

const caller = appRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: "127.34.0.1" } },
  res: { setHeader: vi.fn() },
  user: null,
} as unknown as TrpcContext);
const giPayload = (id: string, rank: number, uid = "829000001") => ({
  uid,
  playerInfo: { nickname: "Fixture", level: 60 },
  avatarInfoList: [
    {
      avatarId: Number(id),
      propMap: { "4001": { val: 90 } },
      talentIdList: Array.from({ length: rank }, (_, i) => i + 1),
      fightPropMap: {
        "20": 0.55,
        "22": 1.8,
        "23": 1.6,
        "28": 80,
        "2000": 18000,
        "2001": 1900,
        "2002": 2100,
      },
      equipList: [],
    },
  ],
});
afterEach(() => vi.unstubAllGlobals());

describe("第34バッチ・2名（原神Ver.7.3）の図鑑と最終API返却", () => {
  it.each(Object.entries(BATCH34_CHARACTER_METADATA))(
    "%s は確認済みID・個別ガイド・凸・履歴を返す",
    async (id, entry) => {
      const payload = giPayload(id, 3, `834${id.slice(-6)}`);
      const before = structuredClone(payload);
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string | URL | Request) => {
          const url = String(input);
          if (url.endsWith(".json"))
            return new Response("{}", {
              headers: { "content-type": "application/json" },
            });
          if (url.includes(`/api/uid/${payload.uid}`))
            return new Response(JSON.stringify(payload), {
              headers: { "content-type": "application/json" },
            });
          throw Error(`Unexpected fixture request: ${url}`);
        })
      );
      const character = (
        await caller.build.lookup({ game: "genshin", uid: payload.uid })
      ).characters[0]!;
      const reference = await caller.build.reference({
        game: "genshin",
        name: entry.name,
      });
      expect(character.identity?.key).toBe(`genshin:${id}`);
      expect(character.name).toBe(entry.name);
      expect(character.portrait).toContain(entry.sideIcon);
      expect(character.element).not.toBe("");
      expect(character.guide).toEqual(reference.guide);
      expect(character.guide.profileId).toBe(
        `curated:batch34:genshin:${entry.name}`
      );
      expect(character.guide.targets).toEqual([]);
      expect(character.comparisons).toEqual([]);
      expect(character.recommendations).toEqual([]);
      expect(character.partyRecommendations).toEqual(
        reference.partyRecommendations
      );
      expect(character.partyRecommendations!.options.length).toBeGreaterThan(0);
      for (const team of character.partyRecommendations!.options) {
        expect(team.members).toHaveLength(4);
        expect(team.members.some(m => m.name.ja === entry.name)).toBe(true);
        expect(team.targetChanges).toEqual([]);
      }
      expect(character.constellations?.dataStatus).toBe("curated");
      expect(character.constellations?.effects).toEqual(
        reference.constellations.effects
      );
      expect(character.constellations?.effects.map(e => e.level)).toEqual([
        1, 2, 3, 4, 5, 6,
      ]);
      expect(character.constellations?.activeTargetChanges).toEqual([]);
      expect(character.allStats).toEqual(
        normalizeGenshinPayload(giPayload(id, 0), { characters: {}, loc: {} })
          .characters[0]!.allStats
      );
      expect(payload).toEqual(before);
      const history = (await caller.build.guideHistory()).characters.find(
        c => c.game === "genshin" && c.name === entry.name
      )!;
      expect(history.profileId).toBe(character.guide.profileId);
      expect(history.events.some(e => e.title.startsWith("第34バッチ"))).toBe(
        true
      );
      expect(reference.batch).toBe(34);
    }
  );
  it.each(Object.entries(BATCH34_CHARACTER_METADATA))(
    "%s の同名別ID・別ゲーム・派生には適用しない",
    (id, entry) => {
      const wrong = resolveCharacterIdentity("genshin", "19999999", entry.name);
      expect(genshinGuide(entry.name, wrong).profileId).toBeUndefined();
      expect(
        genshinGuide(entry.name, {
          ...resolveCharacterIdentity("genshin", id),
          variantOf: entry.name,
        }).profileId
      ).toBeUndefined();
      expect(
        genshinGuide(entry.name, {
          ...resolveCharacterIdentity("genshin", id),
          resolved: false,
        }).profileId
      ).toBeUndefined();
      expect(
        genshinGuide(
          entry.name,
          resolveCharacterIdentity("zzz", id, entry.name)
        ).profileId
      ).toBeUndefined();
      const character = normalizeGenshinPayload(giPayload("19999999", 6), {
        characters: { "19999999": { NameTextMapHash: 1 } },
        loc: { ja: { "1": entry.name } },
      }).characters[0]!;
      expect(character.guide.targets).toEqual([]);
      expect(character.partyRecommendations?.options).toEqual([]);
      expect(character.constellations?.dataStatus).toBe("preparing");
      expect(
        constellationProfileFor(
          { ...resolveCharacterIdentity("genshin", id), variantOf: entry.name },
          6
        ).dataStatus
      ).toBe("preparing");
    }
  );
  it("アナスターシャ・ダニカの元素・武器種と凸の数値・条件を省略しない", () => {
    const anastasya = constellationProfileFor(resolveCharacterIdentity("genshin", "10000149"), 6);
    const danica = constellationProfileFor(resolveCharacterIdentity("genshin", "10000147"), 6);
    expect(anastasya.effects[0]!.name.ja).toBe("往年へいまだ消えざる心へ");
    expect(anastasya.effects[0]!.description.ja).toContain("本来の300%");
    expect(anastasya.effects[1]!.description.ja).toContain("会心ダメージ+50%、継続時間30秒");
    expect(anastasya.effects[3]!.description.ja).toContain("本来の130%");
    expect(anastasya.effects[5]!.description.ja).toContain("15秒ごとに1回のみ");
    expect(danica.effects[0]!.name.ja).toBe("氷の宮殿の侍女");
    expect(danica.effects[0]!.description.ja).toContain("14秒ごとに1回のみ");
    expect(danica.effects[1]!.description.ja).toContain("攻撃力の500%分");
    expect(danica.effects[3]!.description.ja).toContain("3.5秒ごとに1回のみ");
    expect(danica.effects[5]!.description.ja).toContain("会心ダメージは最大100%まで");
    for (const profile of [anastasya, danica]) {
      expect(profile.activeTargetChanges).toEqual([]);
      for (const effect of profile.effects) expect(effect.description.ja).not.toMatch(/\*\*|<color|\{LINK/);
    }
    expect(BATCH34_CHARACTER_METADATA["10000149"]).toMatchObject({ name: "アナスターシャ", element: "Ice", weaponType: "WEAPON_BOW" });
    expect(BATCH34_CHARACTER_METADATA["10000147"]).toMatchObject({ name: "ダニカ", element: "Electric", weaponType: "WEAPON_CLAYMORE" });
  });
  it("推奨PTは本人を含む実名4名で、ダニカはアナスターシャ起点の2編成も参照する", async () => {
    const anastasya = await caller.build.reference({ game: "genshin", name: "アナスターシャ" });
    const danica = await caller.build.reference({ game: "genshin", name: "ダニカ" });
    expect(anastasya.partyRecommendations.options.map(o => o.id)).toEqual([
      "team-genshin-アナスターシャ-b34-1",
      "team-genshin-アナスターシャ-b34-2",
      "team-genshin-アナスターシャ-b34-3",
    ]);
    expect(danica.partyRecommendations.options.map(o => o.id)).toEqual([
      "team-genshin-アナスターシャ-b34-1@ダニカ",
      "team-genshin-アナスターシャ-b34-3@ダニカ",
      "team-genshin-ダニカ-b34-1",
    ]);
    expect(anastasya.partyAppearances.map(a => a.teamId)).toContain("team-genshin-ダニカ-b34-1");
  });
  it("第35バッチ後の279名の台帳と編成採否に漏れがない", () => {
    const ledger = characterUpdateLedger();
    expect(ledger).toMatchObject({ total: 279, reviewed: 279, pending: 0, nextBatch: { id: 36, names: [] } });
    expect(ledger.byGame.genshin).toEqual({ total: 125, reviewed: 125, pending: 0 });
    expect(teamStoreIssues()).toEqual([]);
    expect(uncoveredLinks()).toEqual([]);
  });
});
