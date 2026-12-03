import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CHARACTER_GUIDE_CATALOG } from "./characterGuideCatalog";
import { appRouter } from "./routers";
import { getSearchIndex } from "./searchIndex";

describe("build.searchIndex (§3.3)", () => {
  it("全ゲームの用語・キャラクターを含みプロセス単位でキャッシュされる", () => {
    const first = getSearchIndex();
    const second = getSearchIndex();
    expect(first).toBe(second);

    expect(first.characters.length).toBe(
      CHARACTER_GUIDE_CATALOG.hsr.length +
        CHARACTER_GUIDE_CATALOG.genshin.length +
        CHARACTER_GUIDE_CATALOG.zzz.length
    );

    const gamesWithTerms = new Set(first.terms.map((term) => term.game));
    expect(gamesWithTerms.has("hsr")).toBe(true);
    expect(gamesWithTerms.has("genshin")).toBe(true);
    expect(gamesWithTerms.has("zzz")).toBe(true);

    const sampleTerm = first.terms[0];
    expect(sampleTerm).toBeDefined();
    expect("body" in (sampleTerm as Record<string, unknown>)).toBe(false);
    expect("summary" in (sampleTerm as Record<string, unknown>)).toBe(false);
    expect("spoiler" in (sampleTerm as Record<string, unknown>)).toBe(false);
  });

  it("gzip 圧縮後のサイズが 300 KB 未満であり、tRPC router から取得できる", async () => {
    const caller = appRouter.createCaller({ user: null, req: {}, res: {} } as never);
    const payload = await caller.build.searchIndex();
    const jsonBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
    const gzipBytes = gzipSync(JSON.stringify(payload)).byteLength;

    expect(jsonBytes).toBeGreaterThan(0);
    expect(gzipBytes).toBeLessThan(300 * 1024);
  });
});
