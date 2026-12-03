// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TranslationFeedbackModal from "./TranslationFeedbackModal";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), toastSuccess: vi.fn() }));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess },
}));

vi.mock("@/lib/trpc", () => ({
  trpc: {
    feedback: {
      submit: {
        useMutation: () => ({ mutate: mocks.mutate, isPending: false }),
      },
    },
  },
}));

beforeEach(() => {
  window.localStorage.setItem("starrail-build-advisor.language", "ja");
  mocks.mutate.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.mutate.mockImplementation((_input, options) => options?.onSuccess?.({ success: true }));
});

afterEach(cleanup);

describe("TranslationFeedbackModal (§4.4)", () => {
  it("トリガー押下でモーダルが開き initialOriginalText が事前入力され、送信で自動閉鎖とトースト通知を行う", () => {
    render(
      <LanguageProvider enabledLanguages={["ja", "en", "zh-CN"]}>
        <TranslationFeedbackModal pagePath="/glossary" initialOriginalText="撃破特効" />
      </LanguageProvider>
    );

    expect(screen.queryByTestId("translation-feedback-modal")).toBeNull();
    fireEvent.click(screen.getByTestId("translation-feedback-trigger"));

    expect(screen.getByTestId("translation-feedback-modal")).toBeTruthy();
    expect((screen.getByLabelText("該当する文言（任意）") as HTMLTextAreaElement).value).toBe("撃破特効");

    fireEvent.change(screen.getByLabelText("改善案・正しい表現"), { target: { value: "より自然な表記へ調整したい。" } });
    fireEvent.click(screen.getByRole("button", { name: "フィードバックを送信" }));

    expect(mocks.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        pagePath: "/glossary",
        originalText: "撃破特効",
        suggestedText: "より自然な表記へ調整したい。",
      }),
      expect.any(Object)
    );
    expect(mocks.toastSuccess).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("translation-feedback-modal")).toBeNull();
  });
});
