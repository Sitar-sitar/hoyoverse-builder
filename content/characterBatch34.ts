// Enka公開store/gi/avatars.json・locs.json（2026-12-16更新 6e70e46）。genshin-db は未更新（最新 8e5badd = Ver.7.2）。第34バッチの確認済みID。
export const BATCH34_CHARACTER_METADATA: Record<
  string,
  {
    name: string;
    element: string;
    weaponType: string;
    sideIcon: string;
    portrait: string;
  }
> = {
  "10000147": {
    "name": "ダニカ",
    "element": "Electric",
    "weaponType": "WEAPON_CLAYMORE",
    "sideIcon": "UI_AvatarIcon_Side_Danica",
    "portrait": "https://upload-os-bbs.mihoyo.com/game_record/genshin/character_icon/UI_AvatarIcon_Danica.png"
  },
  "10000149": {
    "name": "アナスターシャ",
    "element": "Ice",
    "weaponType": "WEAPON_BOW",
    "sideIcon": "UI_AvatarIcon_Side_Anastasya",
    "portrait": "https://upload-os-bbs.mihoyo.com/game_record/genshin/character_icon/UI_AvatarIcon_Anastasya.png"
  }
};
