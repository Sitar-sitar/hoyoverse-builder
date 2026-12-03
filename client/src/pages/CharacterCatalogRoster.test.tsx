// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import CharacterCatalog from "./CharacterCatalog";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";

const catalogEntries = [
  { game: "hsr" as const, name: "ホタル", identityKey: "hsr:1310", status: "reviewed" as const, batch: 1 },
  { game: "hsr" as const, name: "ルアン・メェイ", identityKey: "hsr:1303", status: "reviewed" as const, batch: 1 },
];

const referenceByName: Record<string, unknown> = {
  ホタル: {
    game: "hsr",
    name: "ホタル",
    status: "reviewed",
    batch: 1,
    guide: {
      profileId: "break-dps",
      headline: "撃破特効を重視。",
      relicSet: "鉄騎4",
      planarSet: "劫火2",
      mainStats: [],
      targets: [],
      context: { assumption: "", priorities: [] },
      gameVersion: "3.0",
      dataAsOf: "2026-09-01",
      updatedAt: "2026-09-01",
      sourceLabel: "公式",
      sourceUrl: "https://example.com",
    },
    partyRecommendations: { gameVersion: "3.0", options: [] },
    partyAppearances: [],
    constellations: { rankLabel: { ja: "星魂", en: "Eidolon", "zh-CN": "星魂" }, dataStatus: "pending", effects: [], gameVersion: "3.0", dataAsOf: "2026-09-01", updatedAt: "2026-09-01", sourceLabel: "公式", sourceUrl: "https://example.com" },
  },
  "ルアン・メェイ": {
    game: "hsr",
    name: "ルアン・メェイ",
    status: "reviewed",
    batch: 1,
    guide: {
      profileId: "support",
      headline: "撃破効率支援。",
      relicSet: "時計屋4",
      planarSet: "ウェンワーク2",
      mainStats: [],
      targets: [],
      context: { assumption: "", priorities: [] },
      gameVersion: "3.0",
      dataAsOf: "2026-09-01",
      updatedAt: "2026-09-01",
      sourceLabel: "公式",
      sourceUrl: "https://example.com",
    },
    partyRecommendations: { gameVersion: "3.0", options: [] },
    partyAppearances: [],
    constellations: { rankLabel: { ja: "星魂", en: "Eidolon", "zh-CN": "星魂" }, dataStatus: "pending", effects: [], gameVersion: "3.0", dataAsOf: "2026-09-01", updatedAt: "2026-09-01", sourceLabel: "公式", sourceUrl: "https://example.com" },
  },
};

vi.mock("@/contexts/DisplaySettingsContext", () => ({
  useDisplayVariant: () => "legacy",
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn() },
}));

vi.mock("@/lib/trpc", () => ({
  trpc: {
    build: {
      referenceCatalog: {
        useQuery: () => ({
          data: { total: 2, reviewed: 2, pending: 0, dataAsOf: "2026-09-01", games: { hsr: catalogEntries, genshin: [], zzz: [] } },
          isLoading: false,
          isSuccess: true,
          isError: false,
          refetch: () => undefined,
        }),
      },
      reference: {
        useQuery: ({ name }: { name: string }) => ({
          data: referenceByName[name] ?? undefined,
          isLoading: false,
          isFetching: false,
          error: null,
          refetch: () => undefined,
        }),
      },
    },
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("starrail-build-advisor.language", "ja");
  window.history.replaceState({}, "", "/characters?game=hsr&character=ホタル");
});

afterEach(cleanup);

function renderCatalog() {
  return render(
    <LanguageProvider>
      <Router>
        <CharacterCatalog />
      </Router>
    </LanguageProvider>
  );
}

describe("CharacterCatalog UserRoster integration (§4.2)", () => {
  it("詳細・一覧の所持/お気に入り操作と URL 絞り込み・バックアップ検証が連動する", () => {
    renderCatalog();

    expect(screen.getByTestId("catalog-owned-count").textContent).toBe("所持 0 / 2");

    // 詳細から所持トグル
    fireEvent.click(screen.getByTestId("catalog-detail-owned-toggle"));
    expect(screen.getByTestId("catalog-owned-count").textContent).toBe("所持 1 / 2");

    // 一覧行のお気に入りボタンを押しても選択中キャラ（ホタル）が変わらない
    fireEvent.click(screen.getByTestId("catalog-fav-ルアン・メェイ"));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("ホタル");

    // 所持のみフィルター（URL owned=1）
    fireEvent.click(screen.getByTestId("catalog-filter-owned"));
    expect(window.location.search).toContain("owned=1");
    expect(screen.getByTestId("catalog-fav-ホタル")).toBeTruthy();
    expect(screen.queryByTestId("catalog-fav-ルアン・メェイ")).toBeNull();

    // お気に入りのみフィルターへ切り替え（両方で0件 -> クリアで解除）
    fireEvent.click(screen.getByTestId("catalog-filter-owned"));
    fireEvent.click(screen.getByTestId("catalog-filter-fav"));
    expect(window.location.search).toContain("fav=1");
    expect(screen.getByTestId("catalog-fav-ルアン・メェイ")).toBeTruthy();
    expect(screen.queryByTestId("catalog-fav-ホタル")).toBeNull();

    // 不正 JSON インポートを拒否し、有効 JSON を復元する
    const textarea = screen.getByLabelText("JSONを貼り付けて復元");
    fireEvent.change(textarea, { target: { value: "{bad" } });
    fireEvent.click(screen.getByRole("button", { name: "復元する" }));
    expect(screen.getByTestId("catalog-roster-import-status").textContent).toBe("JSONの形式が正しくありません");

    fireEvent.change(textarea, {
      target: { value: JSON.stringify({ version: 1, owned: ["hsr:1310", "hsr:1303"], favorites: [] }) },
    });
    fireEvent.click(screen.getByRole("button", { name: "復元する" }));
    expect(screen.getByTestId("catalog-roster-import-status").textContent).toContain("所持 2 件・お気に入り 0 件");
    expect(screen.getByTestId("catalog-owned-count").textContent).toBe("所持 2 / 2");
  });
});
