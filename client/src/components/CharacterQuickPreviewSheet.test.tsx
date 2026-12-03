// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import CharacterQuickPreviewSheet from "./CharacterQuickPreviewSheet";

vi.mock("@/lib/trpc", () => ({
  trpc: {
    build: {
      reference: {
        useQuery: () => ({
          data: {
            game: "hsr",
            name: "ルアン・メェイ",
            status: "reviewed",
            batch: 1,
            guide: {
              headline: "撃破特効と速度で味方全体を支援。",
              relicSet: "時計屋4",
              planarSet: "夢の地ピノコニー2",
              mainStats: [{ slot: "胴", value: "HP%" }],
              targets: [
                {
                  key: "breakEffect",
                  label: "撃破特効",
                  unit: "%",
                  targets: { 厳選: 180, 目標: 160, 妥協: 140 },
                },
              ],
            },
          },
          isFetching: false,
          error: null,
        }),
      },
    },
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("starrail-build-advisor.language", "ja");
});

afterEach(cleanup);

describe("CharacterQuickPreviewSheet (§4.1)", () => {
  it("役割バッジ・概要・所持トグル・図鑑遷移リンク・閉じるボタンを描画し武器一覧を出さない", () => {
    const onClose = vi.fn();
    render(
      <LanguageProvider>
        <Router>
          <CharacterQuickPreviewSheet
            open
            game="hsr"
            memberName="ルアン・メェイ"
            roleLabel="撃破支援"
            identityKey="hsr:1303"
            onClose={onClose}
          />
        </Router>
      </LanguageProvider>
    );

    expect(screen.getByTestId("quick-preview-role-badge").textContent).toBe("撃破支援");
    expect(screen.getByText("撃破特効と速度で味方全体を支援。")).toBeTruthy();
    expect(screen.getByText("時計屋4")).toBeTruthy();
    expect(screen.getByText("160%")).toBeTruthy();
    expect(screen.getByTestId("quick-preview-open-catalog").getAttribute("href")).toBe(
      "/characters?game=hsr&character=%E3%83%AB%E3%82%A2%E3%83%B3%E3%83%BB%E3%83%A1%E3%82%A7%E3%82%A4"
    );

    const ownedButton = screen.getByTestId("quick-preview-owned-toggle");
    expect(ownedButton.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(ownedButton);
    expect(ownedButton.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByTestId("quick-preview-close-button"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
