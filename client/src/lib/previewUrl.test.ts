// @vitest-environment jsdom
import {
  buildUrlWithPreview,
  closePreviewHistory,
  isPreviewPushedState,
  pushPreviewHistory,
  readPreviewParam,
  stripPreviewParamFromUrl,
} from "./previewUrl";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("previewUrl (§4.1)", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?game=hsr");
  });

  it("readPreviewParam と buildUrlWithPreview が既存クエリ・ハッシュを保ったまま preview を操作する", () => {
    expect(readPreviewParam("?game=hsr")).toBeNull();
    expect(readPreviewParam("?game=hsr&preview=%20ホタル%20")).toBe("ホタル");
    expect(buildUrlWithPreview("https://example.com/?game=hsr#section-parties", "ホタル")).toBe(
      "/?game=hsr&preview=%E3%83%9B%E3%82%BF%E3%83%AB#section-parties"
    );
    expect(buildUrlWithPreview("https://example.com/?game=hsr&preview=ホタル#section-parties", null)).toBe(
      "/?game=hsr#section-parties"
    );
  });

  it("pushPreviewHistory は previewPushed state を積み、closePreviewHistory で back() する", () => {
    const backSpy = vi.spyOn(window.history, "back").mockImplementation(() => {});
    pushPreviewHistory("ルアン・メェイ");

    expect(window.location.search).toContain("preview=");
    expect(isPreviewPushedState(window.history.state)).toBe(true);

    closePreviewHistory();
    expect(backSpy).toHaveBeenCalledTimes(1);
    backSpy.mockRestore();
  });

  it("直リンクの ?preview= は stripPreviewParamFromUrl で replaceState 除去し、closePreviewHistory でも history.back を呼ばない", () => {
    const backSpy = vi.spyOn(window.history, "back").mockImplementation(() => {});
    window.history.replaceState({}, "", "/?game=hsr&preview=ホタル");
    expect(isPreviewPushedState(window.history.state)).toBe(false);

    stripPreviewParamFromUrl();
    expect(window.location.search).toBe("?game=hsr");

    window.history.replaceState({}, "", "/?game=hsr&preview=ホタル");
    closePreviewHistory();
    expect(backSpy).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?game=hsr");
    backSpy.mockRestore();
  });
});
