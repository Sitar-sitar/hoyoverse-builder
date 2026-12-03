import { describe, expect, it } from "vitest";
import { applyCatalogGameSwitch, buildCatalogUrl, parseCatalogUrl } from "./catalogUrl";

describe("catalogUrl", () => {
  it("restores valid state from URL query parameters", () => {
    const state = parseCatalogUrl("?game=zzz&character=%E3%82%A8%E3%83%AC%E3%83%B3&q=+%E3%82%BD%E3%82%A6+&status=reviewed&batch=12&sort=batch");
    expect(state).toEqual({
      game: "zzz",
      character: "エレン",
      q: "ソウ",
      status: "reviewed",
      batch: 12,
      sort: "batch",
    });
  });

  it("ignores invalid game, status, batch, and sort values and falls back to defaults", () => {
    expect(parseCatalogUrl("?game=constructor&status=invalid&batch=-3&sort=name")).toEqual({
      game: "hsr",
      character: "",
      q: "",
      status: "all",
      batch: null,
      sort: "catalog",
    });
    expect(parseCatalogUrl("?game=genshin&batch=abc")).toEqual({
      game: "genshin",
      character: "",
      q: "",
      status: "all",
      batch: null,
      sort: "catalog",
    });
    expect(parseCatalogUrl("?batch=0")).toEqual({
      game: "hsr",
      character: "",
      q: "",
      status: "all",
      batch: null,
      sort: "catalog",
    });
  });

  it("resets batch, character, keyword, and status when switching games while preserving sort", () => {
    const current = {
      game: "zzz" as const,
      character: "エレン",
      q: "エ",
      status: "reviewed" as const,
      batch: 3,
      sort: "batch" as const,
    };
    expect(applyCatalogGameSwitch(current, "hsr")).toEqual({
      game: "hsr",
      character: "",
      q: "",
      status: "all",
      batch: null,
      sort: "batch",
    });
  });

  it("builds URL preserving unknown parameters and hash", () => {
    const next = buildCatalogUrl(
      "https://example.com/characters?game=zzz&ref=x#top",
      { game: "zzz", character: "エレン", q: "  テスト  ", status: "pending", batch: 5, sort: "batch" },
      { includeShelfParams: true },
    );
    expect(next).toBe("/characters?game=zzz&ref=x&character=%E3%82%A8%E3%83%AC%E3%83%B3&q=%E3%83%86%E3%82%B9%E3%83%88&status=pending&batch=5&sort=batch#top");
  });

  it("does not delete shelf parameters from URL in legacy mode", () => {
    const next = buildCatalogUrl(
      "https://example.com/characters?game=hsr&status=reviewed&batch=5&sort=batch#top",
      { game: "hsr", character: "ホタル", q: "", status: "all", batch: null, sort: "catalog" },
      { includeShelfParams: false },
    );
    expect(next).toBe("/characters?game=hsr&status=reviewed&batch=5&sort=batch&character=%E3%83%9B%E3%82%BF%E3%83%AB#top");
  });

  it("parses and builds owned=1 and fav=1 filter parameters in both modes", () => {
    expect(parseCatalogUrl("?game=hsr&owned=1&fav=1")).toEqual({
      game: "hsr",
      character: "",
      q: "",
      status: "all",
      batch: null,
      sort: "catalog",
      owned: true,
      fav: true,
    });
    const next = buildCatalogUrl(
      "https://example.com/characters?game=hsr",
      { game: "hsr", character: "", q: "", status: "all", batch: null, sort: "catalog", owned: true, fav: true },
      { includeShelfParams: false },
    );
    expect(next).toBe("/characters?game=hsr&owned=1&fav=1");
  });
});
