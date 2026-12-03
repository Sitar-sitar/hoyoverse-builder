import type { ShelfSort, ShelfStatusFilter } from "@/components/variants/CatalogShelf";

export type CatalogGameId = "hsr" | "genshin" | "zzz";

export const CATALOG_GAMES: readonly CatalogGameId[] = ["hsr", "genshin", "zzz"];

export interface CatalogUrlState {
  game: CatalogGameId;
  character: string;
  q: string;
  status: ShelfStatusFilter;
  batch: number | null;
  sort: ShelfSort;
  owned?: boolean;
  fav?: boolean;
}

export function isCatalogGameId(value: string | null): value is CatalogGameId {
  return value !== null && (CATALOG_GAMES as readonly string[]).includes(value);
}

export function parseCatalogUrl(search: string): CatalogUrlState {
  const params = new URLSearchParams(search);
  const rawGame = params.get("game");
  const game: CatalogGameId = isCatalogGameId(rawGame) ? rawGame : "hsr";
  const character = params.get("character") ?? "";
  const q = (params.get("q") ?? "").trim();

  const rawStatus = params.get("status");
  const status: ShelfStatusFilter =
    rawStatus === "reviewed" || rawStatus === "pending" || rawStatus === "all" ? rawStatus : "all";

  const rawBatch = (params.get("batch") ?? "").trim();
  let batch: number | null = null;
  if (/^\d+$/.test(rawBatch)) {
    const parsed = Number(rawBatch);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      batch = parsed;
    }
  }

  const rawSort = params.get("sort");
  const sort: ShelfSort = rawSort === "batch" || rawSort === "catalog" ? rawSort : "catalog";

  const owned = params.get("owned") === "1";
  const fav = params.get("fav") === "1";

  return {
    game,
    character,
    q,
    status,
    batch,
    sort,
    ...(owned ? { owned: true } : {}),
    ...(fav ? { fav: true } : {}),
  };
}

export interface BuildCatalogUrlOptions {
  /** 旧表示（legacy）では status・batch・sort を読み捨てるが、URL からは消さない。 */
  includeShelfParams: boolean;
}

export function buildCatalogUrl(
  href: string,
  state: CatalogUrlState,
  options: BuildCatalogUrlOptions,
): string {
  const url = new URL(href);
  url.searchParams.set("game", state.game);

  if (state.character) {
    url.searchParams.set("character", state.character);
  } else {
    url.searchParams.delete("character");
  }

  const trimmedQ = state.q.trim();
  if (trimmedQ) {
    url.searchParams.set("q", trimmedQ);
  } else {
    url.searchParams.delete("q");
  }

  if (state.owned) {
    url.searchParams.set("owned", "1");
  } else {
    url.searchParams.delete("owned");
  }

  if (state.fav) {
    url.searchParams.set("fav", "1");
  } else {
    url.searchParams.delete("fav");
  }

  if (options.includeShelfParams) {
    if (state.status !== "all") {
      url.searchParams.set("status", state.status);
    } else {
      url.searchParams.delete("status");
    }

    if (state.batch !== null) {
      url.searchParams.set("batch", String(state.batch));
    } else {
      url.searchParams.delete("batch");
    }

    if (state.sort !== "catalog") {
      url.searchParams.set("sort", state.sort);
    } else {
      url.searchParams.delete("sort");
    }
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function applyCatalogGameSwitch(state: CatalogUrlState, nextGame: CatalogGameId): CatalogUrlState {
  if (state.game === nextGame) return state;
  return {
    game: nextGame,
    character: "",
    q: "",
    status: "all",
    batch: null,
    sort: state.sort,
    ...(state.owned ? { owned: true } : {}),
    ...(state.fav ? { fav: true } : {}),
  };
}
