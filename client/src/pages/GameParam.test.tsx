// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CharacterCatalog from "./CharacterCatalog";
import Home from "./Home";

/**
 * 再現テスト: URL の ?game= に JavaScript の組み込み名（constructor・__proto__ 等）を渡しても画面が壊れない。
 * 修正前は `requestedGame in GAMES` が継承した名前も通し、図鑑は例外、照会ページはゲーム未選択になっていた。
 * 設計: docs/修正設計書_HSR_Enka遺物部位とgameパラメータ判定_2026-12-02.md
 */

const text = (value: string) => ({ ja: value, en: value, "zh-CN": value });
const reference = {
  game: "hsr", name: "ホタル", status: "reviewed", batch: 1,
  guide: { headline: "検証用", relicSet: "—", planarSet: "—", mainStats: [], targets: [] },
  partyRecommendations: { gameVersion: "3.0", dataAsOf: "2026-08-25", updatedAt: "2026-08-25", options: [] },
  constellations: { rankLabel: text("星魂"), acquiredRank: 0, dataStatus: "preparing", effects: [] },
};

vi.mock("@/contexts/DisplaySettingsContext", () => ({ useDisplayVariant: () => "legacy" }));
vi.mock("@/lib/uidHistory", () => ({ MAX_UID_LABEL_LENGTH: 20, isValidUidForGame: () => false, loadLastUid: () => "", loadUidHistory: () => [], saveLastUid: () => undefined, updateUidLabel: () => [], removeUidHistoryEntry: () => ({ entries: [], removed: null, previousIndex: -1 }), restoreUidHistoryEntry: () => [] }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    build: {
      lookup: { useQuery: () => ({ data: undefined, isFetching: false, error: null }) },
      referenceCatalog: { useQuery: () => ({ data: { total: 1, reviewed: 1, games: { hsr: [{ game: "hsr", name: "ホタル", status: "reviewed", batch: 1 }], genshin: [], zzz: [] } }, isLoading: false, isSuccess: true }) },
      reference: { useQuery: (_input: unknown, options: { enabled?: boolean }) => ({ data: options.enabled ? reference : undefined, isFetching: false, error: null }) },
    },
  },
}));

describe("URL の game パラメータ", () => {
  beforeEach(() => window.localStorage.setItem("starrail-build-advisor.language", "ja"));
  afterEach(() => cleanup());

  it.each(["constructor", "__proto__", "toString"])("図鑑は ?game=%s でも例外にならず HSR で開く", (game) => {
    window.history.replaceState({}, "", `/characters?game=${game}`);
    render(<LanguageProvider><CharacterCatalog /></LanguageProvider>);
    expect(screen.getByRole("heading", { level: 2, name: "ホタル" })).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get("game")).toBe("hsr");
  });

  it.each(["constructor", "__proto__"])("照会ページは ?game=%s でも HSR が選択状態になる", (game) => {
    window.history.replaceState({}, "", `/?game=${game}`);
    render(<LanguageProvider><Home /></LanguageProvider>);
    expect(screen.getByRole("button", { name: "HSR", pressed: true })).toBeTruthy();
  });

  it("正しいゲーム名はそのまま使う", () => {
    window.history.replaceState({}, "", "/?game=zzz");
    render(<LanguageProvider><Home /></LanguageProvider>);
    expect(screen.getByRole("button", { name: "ZZZ", pressed: true })).toBeTruthy();
  });
});
