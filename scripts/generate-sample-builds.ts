import fs from "node:fs";
import path from "node:path";
import { normalizeMihomoPayload } from "../server/buildAdvisor";
import { withLookupPresentation } from "../server/content/presentation";
import { normalizeGenshinPayload, normalizeZzzPayload } from "../server/gameProviders";

const GENERATED_AT = "2026-12-03T00:00:00.000Z";
const GENERATED_DATE = "2026-12-03";
const OUT_DIR = path.resolve(process.cwd(), "client/src/content/sampleBuilds");

function createHsrSample() {
  const normalized = normalizeMihomoPayload({
    player: { uid: "800000000", nickname: "SAMPLE", level: 70 },
    characters: [
      {
        id: "1310",
        name: "ホタル",
        level: 80,
        rank: 1,
        portrait: "image/character_portrait/1310.png",
        path: { name: "壊滅" },
        element: { name: "炎", color: "#dc553a" },
        light_cone: { name: "夢が帰り着く場所", level: 80, rank: 1, icon: "icon/light_cone/23025.png" },
        statistics: [
          { field: "hp", name: "HP", value: 2840, display: "2840", percent: false },
          { field: "atk", name: "攻撃力", value: 2560, display: "2560", percent: false },
          { field: "def", name: "防御力", value: 1120, display: "1120", percent: false },
          { field: "spd", name: "速度", value: 146, display: "146", percent: false },
          { field: "break_dmg", name: "撃破特効", value: 2.5, display: "250.0%", percent: true },
        ],
        properties: [
          { field: "atk", name: "攻撃力", value: 0.42, display: "42.0%", percent: true },
          { field: "spd", name: "速度", value: 42, display: "42", percent: false },
          { field: "break_dmg", name: "撃破特効", value: 2.5, display: "250.0%", percent: true },
        ],
        relics: [
          {
            id: "sample-hsr-1",
            name: "鉄騎の心",
            set_name: "蝗害を一掃せし鉄騎",
            level: 15,
            icon: "icon/relic/119_0.png",
            main_affix: { name: "HP", value: 705, display: "705", percent: false },
            sub_affix: [
              { name: "撃破特効", value: 0.181, display: "18.1%", percent: true },
              { name: "速度", value: 4, display: "4", percent: false },
              { name: "攻撃力%", value: 0.082, display: "8.2%", percent: true },
            ],
          },
          {
            id: "sample-hsr-2",
            name: "鉄騎の銀腕",
            set_name: "蝗害を一掃せし鉄騎",
            level: 15,
            icon: "icon/relic/119_1.png",
            main_affix: { name: "攻撃力", value: 352, display: "352", percent: false },
            sub_affix: [
              { name: "撃破特効", value: 0.226, display: "22.6%", percent: true },
              { name: "速度", value: 6, display: "6", percent: false },
            ],
          },
          {
            id: "sample-hsr-3",
            name: "鉄騎の銀甲",
            set_name: "蝗害を一掃せし鉄騎",
            level: 15,
            icon: "icon/relic/119_2.png",
            main_affix: { name: "攻撃力%", value: 0.432, display: "43.2%", percent: true },
            sub_affix: [
              { name: "撃破特効", value: 0.168, display: "16.8%", percent: true },
              { name: "速度", value: 4, display: "4", percent: false },
            ],
          },
          {
            id: "sample-hsr-4",
            name: "鉄騎の鉄靴",
            set_name: "蝗害を一掃せし鉄騎",
            level: 15,
            icon: "icon/relic/119_3.png",
            main_affix: { name: "速度", value: 25, display: "25", percent: false },
            sub_affix: [
              { name: "撃破特効", value: 0.194, display: "19.4%", percent: true },
              { name: "攻撃力%", value: 0.077, display: "7.7%", percent: true },
            ],
          },
          {
            id: "sample-hsr-5",
            name: "劫火の炉心",
            set_name: "劫火と蓮灯の鋳煉宮",
            level: 15,
            icon: "icon/relic/316_0.png",
            main_affix: { name: "攻撃力%", value: 0.432, display: "43.2%", percent: true },
            sub_affix: [
              { name: "撃破特効", value: 0.233, display: "23.3%", percent: true },
              { name: "速度", value: 4, display: "4", percent: false },
            ],
          },
          {
            id: "sample-hsr-6",
            name: "劫火の蓮灯",
            set_name: "劫火と蓮灯の鋳煉宮",
            level: 15,
            icon: "icon/relic/316_1.png",
            main_affix: { name: "撃破特効", value: 0.648, display: "64.8%", percent: true },
            sub_affix: [
              { name: "速度", value: 4, display: "4", percent: false },
              { name: "攻撃力%", value: 0.116, display: "11.6%", percent: true },
            ],
          },
        ],
      },
    ],
  });

  return withLookupPresentation({
    ...normalized,
    dataSource: "MiHoMo" as const,
    cached: false,
    fetchedAt: GENERATED_AT,
    cacheExpiresAt: GENERATED_AT,
  });
}

function createGenshinSample() {
  const normalized = normalizeGenshinPayload(
    {
      uid: "800000000",
      playerInfo: { nickname: "SAMPLE", level: 60 },
      avatarInfoList: [
        {
          avatarId: 10000089,
          propMap: { "4001": { val: 90 } },
          talentIdList: [1, 2],
          fightPropMap: {
            "20": 0.645, // 会心率 64.5% (要改善)
            "22": 1.68,  // 会心ダメ 168.0% (あと少し)
            "23": 1.72,  // 元素チャージ効率 172.0% (あと少し)
            "28": 42,
            "2000": 41800, // HP 41800 (達成)
            "2001": 1240,
            "2002": 760,
          },
          equipList: [
            {
              itemId: 11513,
              weapon: { level: 90, promoteLevel: 6, affixMap: { "111513": 0 } },
              flat: { itemType: "ITEM_WEAPON", nameTextMapHash: "weaponName", icon: "UI_EquipIcon_Sword_Regalis" },
            },
            {
              itemId: 1,
              reliquary: { level: 21 },
              flat: {
                itemType: "ITEM_RELIQUARY",
                equipType: "EQUIP_BRACER",
                nameTextMapHash: "flowerName",
                setNameTextMapHash: "setName",
                reliquaryMainstat: { mainPropId: "FIGHT_PROP_HP", statValue: 4780 },
                reliquarySubstats: [
                  { appendPropId: "FIGHT_PROP_CRITICAL", statValue: 7.4 },
                  { appendPropId: "FIGHT_PROP_CRITICAL_HURT", statValue: 14.0 },
                  { appendPropId: "FIGHT_PROP_HP_PERCENT", statValue: 9.9 },
                ],
              },
            },
            {
              itemId: 2,
              reliquary: { level: 21 },
              flat: {
                itemType: "ITEM_RELIQUARY",
                equipType: "EQUIP_NECKLACE",
                nameTextMapHash: "plumeName",
                setNameTextMapHash: "setName",
                reliquaryMainstat: { mainPropId: "FIGHT_PROP_ATTACK", statValue: 311 },
                reliquarySubstats: [
                  { appendPropId: "FIGHT_PROP_CRITICAL", statValue: 10.1 },
                  { appendPropId: "FIGHT_PROP_CHARGE_EFFICIENCY", statValue: 11.0 },
                  { appendPropId: "FIGHT_PROP_HP_PERCENT", statValue: 11.1 },
                ],
              },
            },
            {
              itemId: 3,
              reliquary: { level: 21 },
              flat: {
                itemType: "ITEM_RELIQUARY",
                equipType: "EQUIP_SHOES",
                nameTextMapHash: "sandsName",
                setNameTextMapHash: "setName",
                reliquaryMainstat: { mainPropId: "FIGHT_PROP_CHARGE_EFFICIENCY", statValue: 51.8 },
                reliquarySubstats: [
                  { appendPropId: "FIGHT_PROP_CRITICAL_HURT", statValue: 19.4 },
                  { appendPropId: "FIGHT_PROP_HP_PERCENT", statValue: 14.6 },
                ],
              },
            },
            {
              itemId: 4,
              reliquary: { level: 21 },
              flat: {
                itemType: "ITEM_RELIQUARY",
                equipType: "EQUIP_RING",
                nameTextMapHash: "gobletName",
                setNameTextMapHash: "setName",
                reliquaryMainstat: { mainPropId: "FIGHT_PROP_HP_PERCENT", statValue: 46.6 },
                reliquarySubstats: [
                  { appendPropId: "FIGHT_PROP_CRITICAL", statValue: 9.7 },
                  { appendPropId: "FIGHT_PROP_CRITICAL_HURT", statValue: 14.8 },
                  { appendPropId: "FIGHT_PROP_CHARGE_EFFICIENCY", statValue: 9.2 },
                ],
              },
            },
            {
              itemId: 5,
              reliquary: { level: 21 },
              flat: {
                itemType: "ITEM_RELIQUARY",
                equipType: "EQUIP_DRESS",
                nameTextMapHash: "circletName",
                setNameTextMapHash: "setName",
                reliquaryMainstat: { mainPropId: "FIGHT_PROP_CRITICAL", statValue: 31.1 },
                reliquarySubstats: [
                  { appendPropId: "FIGHT_PROP_CRITICAL_HURT", statValue: 21.8 },
                  { appendPropId: "FIGHT_PROP_HP_PERCENT", statValue: 9.9 },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      characters: {
        "10000089": {
          NameTextMapHash: "charName",
          Element: "Water",
          WeaponType: "WEAPON_SWORD_ONE_HAND",
          SideIconName: "UI_AvatarIcon_Side_Furina",
        },
      },
      loc: {
        ja: {
          charName: "フリーナ",
          weaponName: "静水流転の輝き",
          setName: "黄金の劇団",
          flowerName: "黄金の楽章の変奏",
          plumeName: "黄金の鳥の落羽",
          sandsName: "黄金の時代の先声",
          gobletName: "黄金の夜の喧騒",
          circletName: "黄金の劇団の褒賞",
        },
      },
    },
  );

  return withLookupPresentation({
    ...normalized,
    cached: false,
    fetchedAt: GENERATED_AT,
    cacheExpiresAt: GENERATED_AT,
  });
}

function createZzzSample() {
  const property = {
    "11101": { Name: "HP", Format: "{0:0}" },
    "12101": { Name: "AttackBase", Format: "{0:0}" },
    "12102": { Name: "AttackRatio", Format: "{0:0.0}%" },
    "12103": { Name: "AttackFlat", Format: "{0:0}" },
    "12201": { Name: "Impact", Format: "{0:0}" },
    "13101": { Name: "DefBase", Format: "{0:0}" },
    "20101": { Name: "CritRateBase", Format: "{0:0.0}%" },
    "20103": { Name: "CritRateAdd", Format: "{0:0.0}%" },
    "21101": { Name: "CritDmgBase", Format: "{0:0.0}%" },
    "21103": { Name: "CritDmgAdd", Format: "{0:0.0}%" },
    "31201": { Name: "AnomalyMastery", Format: "{0:0}" },
    "31401": { Name: "AnomalyProficiency", Format: "{0:0}" },
  };

  // Base + equipment tuned so attack=2960 (達成), critRate=75.5% (あと少し), critDmg=128.0% (要改善)
  const normalized = normalizeZzzPayload(
    {
      uid: "1300000000",
      PlayerInfo: {
        SocialDetail: { ProfileDetail: { Nickname: "SAMPLE", Level: 60 } },
        ShowcaseDetail: {
          AvatarList: [
            {
              Id: 1091,
              Level: 60,
              TalentLevel: 2,
              Weapon: { Id: 14109, Level: 60, BreakLevel: 0 },
              EquippedList: [
                {
                  Slot: 1,
                  Equipment: {
                    Id: 51001,
                    Uid: "sample-zzz-disc-1",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 11101, PropertyValue: 2200 }],
                    RandomPropertyList: [
                      { PropertyId: 20103, PropertyValue: 240, PropertyLevel: 2 },
                      { PropertyId: 21103, PropertyValue: 480, PropertyLevel: 2 },
                    ],
                  },
                },
                {
                  Slot: 2,
                  Equipment: {
                    Id: 51002,
                    Uid: "sample-zzz-disc-2",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 12103, PropertyValue: 79 }],
                    RandomPropertyList: [
                      { PropertyId: 20103, PropertyValue: 240, PropertyLevel: 2 },
                      { PropertyId: 12102, PropertyValue: 300, PropertyLevel: 2 },
                    ],
                  },
                },
                {
                  Slot: 3,
                  Equipment: {
                    Id: 51003,
                    Uid: "sample-zzz-disc-3",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 13101, PropertyValue: 184 }],
                    RandomPropertyList: [
                      { PropertyId: 21103, PropertyValue: 480, PropertyLevel: 2 },
                      { PropertyId: 20103, PropertyValue: 240, PropertyLevel: 2 },
                    ],
                  },
                },
                {
                  Slot: 4,
                  Equipment: {
                    Id: 51004,
                    Uid: "sample-zzz-disc-4",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 20103, PropertyValue: 600 }],
                    RandomPropertyList: [
                      { PropertyId: 21103, PropertyValue: 480, PropertyLevel: 3 },
                      { PropertyId: 12102, PropertyValue: 300, PropertyLevel: 2 },
                    ],
                  },
                },
                {
                  Slot: 5,
                  Equipment: {
                    Id: 52005,
                    Uid: "sample-zzz-disc-5",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 12102, PropertyValue: 750 }],
                    RandomPropertyList: [
                      { PropertyId: 20103, PropertyValue: 240, PropertyLevel: 3 },
                      { PropertyId: 21103, PropertyValue: 480, PropertyLevel: 2 },
                    ],
                  },
                },
                {
                  Slot: 6,
                  Equipment: {
                    Id: 52006,
                    Uid: "sample-zzz-disc-6",
                    Level: 15,
                    MainPropertyList: [{ PropertyId: 12102, PropertyValue: 750 }],
                    RandomPropertyList: [
                      { PropertyId: 20103, PropertyValue: 250, PropertyLevel: 1 },
                      { PropertyId: 21103, PropertyValue: 480, PropertyLevel: 2 },
                    ],
                  },
                },
              ],
            },
          ],
        },
      },
    },
    {
      avatars: {
        "1091": {
          Name: "Avatar_Miyabi",
          ElementTypes: ["Frost"],
          ProfessionType: "Anomaly",
          Image: "/ui/zzz/IconRoleMiyabi.png",
          BaseProps: {
            "11101": 7673,
            "12101": 880,
            "13101": 606,
            "12201": 86,
            "20101": 1940,
            "21101": 5000,
            "31201": 116,
            "31401": 238,
          },
          GrowthProps: {},
          PromotionProps: [{}],
          CoreEnhancementProps: [{}],
        },
      },
      weapons: {
        "14109": {
          ItemName: "Weapon_Miyabi",
          ImagePath: "/ui/zzz/WeaponMiyabi.png",
          MainStat: { PropertyId: 12101, PropertyValue: 72 },
          SecondaryStat: { PropertyId: 20103, PropertyValue: 50 },
        },
      },
      equipments: {
        Items: {
          "51001": { SuitId: "32600", Rarity: 4 },
          "51002": { SuitId: "32600", Rarity: 4 },
          "51003": { SuitId: "32600", Rarity: 4 },
          "51004": { SuitId: "32600", Rarity: 4 },
          "52005": { SuitId: "31000", Rarity: 4 },
          "52006": { SuitId: "31000", Rarity: 4 },
        },
        Suits: {
          "32600": { Name: "Suit_Branch", SetBonusProps: { "21103": 2400 } },
          "31000": { Name: "Suit_Woodpecker", SetBonusProps: { "20103": 800 } },
        },
      },
      locs: {
        ja: {
          Avatar_Miyabi: "星見雅",
          Weapon_Miyabi: "雹落星殿",
          Suit_Branch: "折枝の刀歌",
          Suit_Woodpecker: "ウッドペッカー・エレクトロ",
        },
      },
      property,
    },
  );

  return withLookupPresentation({
    ...normalized,
    cached: false,
    fetchedAt: GENERATED_AT,
    cacheExpiresAt: GENERATED_AT,
  });
}

function writeSampleFile(filename: string, exportName: string, data: unknown) {
  const content = `import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";

/** Generated by scripts/generate-sample-builds.ts on ${GENERATED_DATE} */
export const SAMPLE_BUILD_GENERATED_DATE = "${GENERATED_DATE}";

export const ${exportName}: inferRouterOutputs<AppRouter>["build"]["lookup"] = ${JSON.stringify(data, null, 2)};
`;
  fs.writeFileSync(path.join(OUT_DIR, filename), content, "utf8");
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const hsr = createHsrSample();
const genshin = createGenshinSample();
const zzz = createZzzSample();

writeSampleFile("hsr.ts", "sampleHsrBuild", hsr);
writeSampleFile("genshin.ts", "sampleGenshinBuild", genshin);
writeSampleFile("zzz.ts", "sampleZzzBuild", zzz);

for (const [label, sample] of [["HSR", hsr], ["Genshin", genshin], ["ZZZ", zzz]] as const) {
  const c = sample.characters[0]!;
  console.log(label, c.name, {
    comparisons: c.comparisons.map((x) => `${x.key}: ${x.current} vs ${x.targets["目標"]}${x.unit}`),
    constellations: c.constellations?.dataStatus,
    parties: c.partyRecommendations?.options.length,
    relics: c.relics.length,
  });
}
