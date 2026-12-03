import { GLOSSARY_CATEGORIES } from "../content/glossary/categories";
import { CHARACTER_GUIDE_CATALOG } from "./characterGuideCatalog";
import { GLOSSARY_INPUTS, type GlossaryGame } from "./content/glossary";

export type SearchIndexTerm = {
  game: GlossaryGame;
  id: string;
  name: string;
  reading: string;
  aliases: string[];
  category: string;
};

export type SearchIndexCharacter = {
  game: GlossaryGame;
  name: string;
};

export type SearchIndexPayload = {
  terms: SearchIndexTerm[];
  characters: SearchIndexCharacter[];
};

const GAMES: readonly GlossaryGame[] = ["hsr", "genshin", "zzz"];
const CATEGORY_LABELS = new Map<string, string>(GLOSSARY_CATEGORIES.map((category) => [category.id, category.label]));

let cachedSearchIndex: SearchIndexPayload | null = null;

/** 横断クイック検索用の軽量インデックス（プロセス単位キャッシュ）。 */
export function getSearchIndex(): SearchIndexPayload {
  if (cachedSearchIndex) return cachedSearchIndex;

  const terms: SearchIndexTerm[] = [];
  const characters: SearchIndexCharacter[] = [];

  for (const game of GAMES) {
    for (const entry of GLOSSARY_INPUTS[game]) {
      terms.push({
        game,
        id: entry.id,
        name: entry.name,
        reading: entry.reading,
        aliases: entry.aliases ? [...entry.aliases] : [],
        category: CATEGORY_LABELS.get(entry.category) ?? entry.category,
      });
    }
    for (const name of CHARACTER_GUIDE_CATALOG[game]) {
      characters.push({ game, name });
    }
  }

  cachedSearchIndex = { terms, characters };
  return cachedSearchIndex;
}
