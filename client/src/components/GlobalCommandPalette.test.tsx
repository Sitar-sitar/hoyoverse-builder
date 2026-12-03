// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import { OPEN_COMMAND_PALETTE_EVENT, SELECT_UID_COMMAND_EVENT } from "@/lib/commandPaletteEvents";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import GlobalCommandPalette from "./GlobalCommandPalette";

const mockData = {
  terms: [
    { game: "hsr" as const, id: "break-effect", name: "撃破特効", reading: "げきはとっこう", aliases: ["Break"], category: "戦闘" },
    { game: "genshin" as const, id: "elemental-mastery", name: "元素熟知", reading: "げんそじゅくち", aliases: ["EM"], category: "戦闘" },
  ],
  characters: [
    { game: "hsr" as const, name: "ホタル" },
    { game: "genshin" as const, name: "フリーナ" },
    { game: "zzz" as const, name: "星見雅" },
  ],
};

const useQueryMock = vi.fn((_input: unknown, options?: { enabled?: boolean }) => ({
  data: options?.enabled ? mockData : undefined,
  isLoading: false,
  isError: false,
}));

vi.mock("@/lib/trpc", () => ({
  trpc: {
    build: {
      searchIndex: {
        useQuery: (input: unknown, options?: { enabled?: boolean }) => useQueryMock(input, options),
      },
    },
  },
}));

vi.mock("@/lib/uidHistory", () => ({
  loadUidHistory: (game: string) =>
    game === "hsr" ? [{ uid: "800012345", label: "開拓者メイン", updatedAt: 100 }] : [],
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

afterEach(() => {
  cleanup();
  useQueryMock.mockClear();
});

beforeEach(() => {
  window.localStorage.setItem("starrail-build-advisor.language", "ja");
  window.history.replaceState({}, "", "/characters");
});

function renderPalette() {
  return render(
    <LanguageProvider>
      <Router>
        <GlobalCommandPalette />
      </Router>
    </LanguageProvider>
  );
}

describe("GlobalCommandPalette (§3.3)", () => {
  it("初期状態では閉じたままで searchIndex を取得せず、Cmd/Ctrl+K で開いて表記ゆれ検索できる", () => {
    renderPalette();
    expect(screen.queryByTestId("global-command-palette")).toBeNull();
    expect(useQueryMock).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: false }));

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByTestId("global-command-palette")).toBeTruthy();

    const input = screen.getByPlaceholderText("キャラ名・用語・よみ・UID で検索...");
    fireEvent.change(input, { target: { value: "ほたる" } });
    expect(screen.getByText("ホタル")).toBeTruthy();
    expect(screen.queryByText("フリーナ")).toBeNull();

    fireEvent.change(input, { target: { value: "げきは" } });
    expect(screen.getByText("撃破特効")).toBeTruthy();
  });

  it("IME 変換中の Enter では項目確定を発火しない", () => {
    renderPalette();
    fireEvent(window, new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));

    const input = screen.getByPlaceholderText("キャラ名・用語・よみ・UID で検索...");
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });

    expect(screen.getByTestId("global-command-palette")).toBeTruthy();
    expect(window.location.pathname).toBe("/characters");
  });

  it("最近のUIDを選択すると ?uid= URL を付けずにイベントと画面遷移を実行する", () => {
    const uidSpy = vi.fn();
    window.addEventListener(SELECT_UID_COMMAND_EVENT, uidSpy);

    renderPalette();
    fireEvent(window, new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
    fireEvent.click(screen.getByText("800012345"));

    expect(uidSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/");
    expect(window.location.search).toBe("?game=hsr");

    window.removeEventListener(SELECT_UID_COMMAND_EVENT, uidSpy);
  });
});
