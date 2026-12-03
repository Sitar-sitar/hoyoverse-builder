// @vitest-environment jsdom
import { LanguageProvider } from "@/contexts/LanguageContext";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./Home";

/** F1・F2: 表示キー topPortal の分岐。照会の状態と処理は Home の既存経路のまま、先頭の見せ方だけが変わることを確かめる。 */

const character = {
  id: "eren", name: "エレン", level: 60, rank: 0, portrait: null, element: "氷", elementColor: null, path: "強攻",
  lightCone: null, relics: [], allStats: [],
  guide: { headline: "検証用", relicSet: "—", planarSet: "—", mainStats: [] },
  comparisons: [], recommendations: [], equipmentActions: [],
};

type LookupMode = "ok" | "empty" | "error" | "fetching";
const mocks = vi.hoisted(() => ({
  variants: {} as Record<string, string>,
  lastUid: "",
  history: [] as Array<{ uid: string; label?: string; updatedAt: number }>,
  saveLastUidCalls: 0,
  toastFn: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  lookupMode: "ok" as LookupMode,
  lookupError: null as unknown,
  lookupRefetch: (() => undefined) as () => unknown,
  lookupInputs: [] as Array<{ game: string; uid: string }>,
  catalogCalls: 0,
  catalog: { data: undefined as unknown, isError: false, refetch: () => undefined as unknown },
}));
vi.mock("sonner", () => ({ toast: mocks.toastFn }));
vi.mock("@/contexts/DisplaySettingsContext", () => ({ useDisplayVariant: (key: string) => mocks.variants[key] ?? "legacy" }));
vi.mock("@/lib/uidHistory", () => ({
  MAX_UID_LABEL_LENGTH: 20,
  isValidUidForGame: (_game: string, uid: string) => /^\d{9,10}$/.test(uid),
  loadLastUid: () => mocks.history[0]?.uid ?? mocks.lastUid,
  loadUidHistory: () => mocks.history,
  saveLastUid: (_game: string, uid: string) => {
    mocks.saveLastUidCalls += 1;
    const existing = mocks.history.find((entry) => entry.uid === uid);
    mocks.history = [
      { uid, ...(existing?.label ? { label: existing.label } : {}), updatedAt: Date.now() },
      ...mocks.history.filter((entry) => entry.uid !== uid),
    ].slice(0, 5);
  },
  updateUidLabel: (_game: string, uid: string, label: string) => {
    const clean = label.trim().slice(0, 20);
    mocks.history = mocks.history.map((entry) =>
      entry.uid === uid ? (clean ? { uid: entry.uid, label: clean, updatedAt: entry.updatedAt } : { uid: entry.uid, updatedAt: entry.updatedAt }) : entry,
    );
    return mocks.history;
  },
  removeUidHistoryEntry: (_game: string, uid: string) => {
    const previousIndex = mocks.history.findIndex((entry) => entry.uid === uid);
    if (previousIndex === -1) return { entries: mocks.history, removed: null, previousIndex: -1 };
    const removed = mocks.history[previousIndex];
    mocks.history = mocks.history.filter((entry) => entry.uid !== uid);
    return { entries: mocks.history, removed, previousIndex };
  },
  restoreUidHistoryEntry: (_game: string, entry: { uid: string; label?: string; updatedAt: number }, index = 0) => {
    const rest = mocks.history.filter((item) => item.uid !== entry.uid);
    mocks.history = [...rest.slice(0, index), entry, ...rest.slice(index)].slice(0, 5);
    return mocks.history;
  },
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    build: {
      lookup: {
        useQuery: (input: { game: string; uid: string }, options: { enabled?: boolean }) => {
          if (!options.enabled) return { data: undefined, isFetching: false, error: null, refetch: mocks.lookupRefetch };
          mocks.lookupInputs.push(input);
          if (mocks.lookupMode === "fetching") return { data: undefined, isFetching: true, error: null, refetch: mocks.lookupRefetch };
          if (mocks.lookupMode === "error") return { data: undefined, isFetching: false, error: mocks.lookupError ?? { message: "照会できませんでした" }, refetch: mocks.lookupRefetch };
          return { data: { player: { uid: input.uid, name: "検証用", level: 60 }, cached: false, fetchedAt: "2026-09-15T08:00:00.000Z", characters: mocks.lookupMode === "ok" ? [character] : [] }, isFetching: false, error: null, refetch: mocks.lookupRefetch };
        },
      },
      referenceCatalog: { useQuery: () => { mocks.catalogCalls += 1; return mocks.catalog; } },
    },
  },
}));

const catalogData = { total: 5, reviewed: 5, games: { hsr: [{}, {}], genshin: [{}], zzz: [{}, {}] } };
const renderHome = (url = "/") => {
  window.history.replaceState({}, "", url);
  return render(<LanguageProvider enabledLanguages={["ja", "en", "zh-CN"]}><Home /></LanguageProvider>);
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "照会する" }));
const portal = () => screen.getByTestId("top-portal");

describe("表示キー topPortal の分岐", () => {
  beforeEach(() => {
    window.localStorage.setItem("starrail-build-advisor.language", "ja");
    mocks.variants = {};
    mocks.lastUid = "";
    mocks.history = [];
    mocks.saveLastUidCalls = 0;
    mocks.toastFn.mockClear();
    mocks.toastFn.success.mockClear();
    mocks.toastFn.error.mockClear();
    mocks.lookupMode = "ok";
    mocks.lookupError = null;
    mocks.lookupRefetch = vi.fn();
    mocks.lookupInputs = [];
    mocks.catalogCalls = 0;
    mocks.catalog = { data: catalogData, isError: false, refetch: vi.fn() };
  });
  afterEach(() => cleanup());

  it("F2 legacy は現行の見出しと利用手順のままで、図鑑の収録数を取得しない", () => {
    renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Build withIntention.");
    expect(screen.queryByTestId("top-portal")).toBeNull();
    expect(screen.getByText("利用手順 / 01—03")).toBeTruthy();
    expect(mocks.catalogCalls).toBe(0);
  });

  it("F2 portal は HSR→原神→ZZZ の順に収録数と入口を出し、取得中は —、失敗時は — と再取得", () => {
    mocks.variants = { topPortal: "portal" };
    const view = renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("HoYoverse Builder");
    expect(screen.queryByText("Intention.")).toBeNull();
    const panels = [...portal().querySelectorAll("[data-testid^='portal-panel-']")].map((panel) => panel.getAttribute("data-game"));
    expect(panels).toEqual(["hsr", "genshin", "zzz"]);
    expect(["hsr", "genshin", "zzz"].map((id) => screen.getByTestId(`portal-count-${id}`).textContent)).toEqual(["2", "1", "2"]);
    expect(within(screen.getByTestId("portal-panel-genshin")).getByRole("link", { name: "図鑑を見る" }).getAttribute("href")).toContain("/characters?game=genshin");
    view.unmount();

    mocks.catalog = { data: undefined, isError: false, refetch: vi.fn() };
    const loading = renderHome();
    expect(screen.getByTestId("portal-count-hsr").textContent).toBe("—");
    expect(screen.queryByRole("button", { name: /再取得/ })).toBeNull();
    loading.unmount();

    const refetch = vi.fn();
    mocks.catalog = { data: undefined, isError: true, refetch };
    renderHome();
    expect(screen.getByTestId("portal-count-zzz").textContent).toBe("—");
    fireEvent.click(screen.getByRole("button", { name: /再取得/ }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("F2 注記と利用手順を3言語で残す", () => {
    mocks.variants = { topPortal: "portal" };
    for (const [language, guide, third] of [["ja", "利用手順 / 01—03", "本サイトは各ゲームの公式"], ["en", "HOW IT WORKS / 01—03", "not an official"], ["zh-CN", "使用步骤 / 01—03", "非任何游戏的官方"]]) {
      window.localStorage.setItem("starrail-build-advisor.language", language);
      const view = renderHome();
      expect(screen.getByText(guide)).toBeTruthy();
      expect(screen.getByTestId("portal-notes").textContent).toContain(third);
      view.unmount();
    }
  });

  it("F1 記憶済み UID・URL の UID は入力欄に入れるだけで、送信前は照会しない", () => {
    mocks.variants = { topPortal: "portal" };
    mocks.lastUid = "800000001";
    const view = renderHome();
    expect((within(screen.getByTestId("portal-panel-hsr")).getByRole("textbox") as HTMLInputElement).value).toBe("800000001");
    view.unmount();
    renderHome("/?game=zzz&uid=1300000001");
    expect((within(screen.getByTestId("portal-panel-zzz")).getByRole("textbox") as HTMLInputElement).value).toBe("1300000001");
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(mocks.lookupInputs).toHaveLength(0);
    submit();
    expect(mocks.lookupInputs.at(-1)).toEqual({ game: "zzz", uid: "1300000001" });
  });

  it("F1 成功後は帯に縮み、UIDの変更は再照会せず結果を保ち、別ゲームを選ぶと結果を消して入力へ戻る", () => {
    mocks.variants = { topPortal: "portal" };
    renderHome("/?game=zzz&uid=1300000001");
    submit();
    expect(portal().dataset.collapsed).toBe("true");
    expect(within(screen.getByRole("group", { name: "ほかのゲーム" })).getAllByRole("button").map((button) => button.textContent)).toEqual(["HSR / 崩壊：スターレイル", "GI / 原神"]);
    expect(screen.getByText("公開キャラクター")).toBeTruthy();
    expect(screen.queryByText("利用手順 / 01—03")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "UIDを変更" }));
    expect(portal().dataset.collapsed).toBe("false");
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    const lookups = mocks.lookupInputs.length;
    fireEvent.change(input, { target: { value: "1300000002" } });
    expect(mocks.lookupInputs.every((entry) => entry.uid === "1300000001")).toBe(true);
    expect(mocks.lookupInputs.length).toBeGreaterThanOrEqual(lookups);
    expect(screen.getByText("公開キャラクター")).toBeTruthy();

    submit();
    expect(portal().dataset.collapsed).toBe("true");
    expect(mocks.lookupInputs.at(-1)).toEqual({ game: "zzz", uid: "1300000002" });

    fireEvent.click(screen.getByRole("button", { name: "GI / 原神" }));
    expect(portal().dataset.collapsed).toBe("false");
    expect(screen.getByTestId("portal-panel-genshin").getAttribute("aria-current")).toBe("true");
    expect(within(screen.getByTestId("portal-panel-genshin")).getByRole("textbox")).toBeTruthy();
    expect(screen.queryByText("公開キャラクター")).toBeNull();
  });

  it("F1 通信中・失敗・0件ではフォームを開いたままにし、失敗後も再送信できる", () => {
    mocks.variants = { topPortal: "portal" };
    mocks.lookupMode = "fetching";
    const view = renderHome("/?game=hsr&uid=800000001");
    submit();
    expect(portal().dataset.collapsed).toBe("false");
    expect((screen.getByRole("button", { name: "照会する" }) as HTMLButtonElement).disabled).toBe(true);
    view.unmount();

    mocks.lookupMode = "error";
    renderHome("/?game=hsr&uid=800000001");
    submit();
    expect(portal().dataset.collapsed).toBe("false");
    expect(screen.getByText("公開プロフィールを取得できませんでした。")).toBeTruthy();
    expect(screen.queryByText("照会できませんでした")).toBeNull();
    mocks.lookupMode = "empty";
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "800000002" } });
    submit();
    expect(mocks.lookupInputs.at(-1)).toEqual({ game: "hsr", uid: "800000002" });
    expect(portal().dataset.collapsed).toBe("false");
    expect(screen.getByRole("textbox")).toBeTruthy();
  });

  it("F1 表示案の切替では Home の入力値を初期化しない", () => {
    mocks.variants = { topPortal: "portal" };
    const view = renderHome("/?game=genshin&uid=800000001");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "800000009" } });
    mocks.variants = {};
    view.rerender(<LanguageProvider enabledLanguages={["ja", "en", "zh-CN"]}><Home /></LanguageProvider>);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("800000009");
    expect(screen.queryByTestId("top-portal")).toBeNull();
  });

  it("Phase 1-2: 入力欄直下の桁数案内と初期設定手順を出し、エラー種別ごとにガイドと再試行を制御する", () => {
    vi.useFakeTimers();
    try {
      mocks.variants = { topPortal: "portal" };
      const initial = renderHome("/?game=genshin&uid=800000001");
      expect(screen.getByText("9〜10桁の数字を入力してください")).toBeTruthy();
      expect(within(screen.getByTestId("profile-setup-guide")).getByText(/キャラクターラインナップ/)).toBeTruthy();
      initial.unmount();

      // profileNotFound: 設定手順3ステップ + 反映待ち注記 + 即時再試行
      mocks.lookupMode = "error";
      mocks.lookupError = { message: "ignored", data: { contentErrorCode: "public.profileNotFound" } };
      const notFoundView = renderHome("/?game=hsr&uid=800000001");
      submit();
      const errorPanel = screen.getByTestId("lookup-error-panel");
      expect(within(errorPanel).getByTestId("profile-setup-guide").textContent).toContain("巡星ビザ");
      expect(within(errorPanel).getByText(/反映されるまで数分かかる/)).toBeTruthy();
      const retryBtn = within(errorPanel).getByRole("button", { name: "再試行" });
      expect(retryBtn.getAttribute("aria-disabled")).toBe("false");
      fireEvent.click(retryBtn);
      expect(mocks.lookupRefetch).toHaveBeenCalledTimes(1);
      notFoundView.unmount();

      // busy (429): 固定30秒待機、aria-disabled="true" と aria-describedby 説明
      mocks.lookupRefetch = vi.fn();
      mocks.lookupError = { message: "ignored", data: { contentErrorCode: "public.busy" } };
      const busyView = renderHome("/?game=hsr&uid=800000001");
      submit();
      const busyRetry = within(screen.getByTestId("lookup-error-panel")).getByRole("button", { name: "再試行" });
      expect(busyRetry.getAttribute("aria-disabled")).toBe("true");
      const describedBy = busyRetry.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy!)?.textContent).toContain("30秒ほど待ってから再試行");
      fireEvent.click(busyRetry);
      expect(mocks.lookupRefetch).not.toHaveBeenCalled();

      // 30秒経過後は再試行できる
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(busyRetry.getAttribute("aria-disabled")).toBe("false");
      fireEvent.click(busyRetry);
      expect(mocks.lookupRefetch).toHaveBeenCalledTimes(1);
      busyView.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it("Phase 1-3: UID履歴チップ・ラベル編集・削除取り消し・コピーと完了トーストが動く", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    mocks.variants = { topPortal: "portal" };
    mocks.history = [
      { uid: "800000001", label: "Main", updatedAt: 20 },
      { uid: "800000002", updatedAt: 10 },
    ];
    renderHome("/?game=hsr");

    // 履歴チップがラベルとUIDで出ている
    const mainChip = screen.getByTestId("uid-chip-800000001");
    expect(mainChip.textContent).toBe("Main");
    expect(mainChip.getAttribute("title")).toBe("800000001");
    expect(screen.getByTestId("uid-chip-800000002").textContent).toBe("800000002");

    // メニューからラベル編集して保存
    fireEvent.click(screen.getByTestId("uid-chip-menu-800000002"));
    fireEvent.click(screen.getByRole("menuitem", { name: "ラベルを編集" }));
    const labelForm = screen.getByTestId("uid-label-form-800000002");
    fireEvent.change(within(labelForm).getByRole("textbox"), { target: { value: "SubAcc" } });
    fireEvent.click(within(labelForm).getByRole("button", { name: "保存" }));
    expect(screen.getByTestId("uid-chip-800000002").textContent).toBe("SubAcc");

    // メニューから削除すると Undo トーストが出て、元に戻すで復元される
    fireEvent.click(screen.getByTestId("uid-chip-menu-800000002"));
    fireEvent.click(screen.getByRole("menuitem", { name: "履歴から削除" }));
    expect(screen.queryByTestId("uid-chip-800000002")).toBeNull();
    expect(mocks.toastFn).toHaveBeenCalledTimes(1);
    const toastOptions = mocks.toastFn.mock.calls[0]?.[1] as { action?: { label: string; onClick: () => void } };
    expect(toastOptions?.action?.label).toBe("元に戻す");
    act(() => {
      toastOptions.action?.onClick();
    });
    expect(screen.getByTestId("uid-chip-800000002").textContent).toBe("SubAcc");

    // チップクリックで即座に照会が走り、完了トーストとアーカイブUIDコピーが動く
    fireEvent.click(screen.getByTestId("uid-chip-800000002"));
    expect(mocks.lookupInputs.at(-1)).toEqual({ game: "hsr", uid: "800000002" });
    expect(mocks.toastFn.success).toHaveBeenCalledWith("読み込み完了：1件のキャラクターを取得しました");

    fireEvent.click(screen.getByTestId("archive-copy-uid"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith("800000002");
    expect(mocks.toastFn.success).toHaveBeenCalledWith("UIDをコピーしました");
  });

  it("Phase 1-4: サンプルデータで試す・UID不保存・フォーカス復帰・外部エラー時のサンプル導線が動く", async () => {
    mocks.variants = { topPortal: "portal" };
    renderHome("/?game=hsr");

    // 初期状態から「サンプルデータで試す」をクリック
    fireEvent.click(screen.getByTestId("portal-try-sample"));
    const banner = await screen.findByTestId("sample-build-banner");
    expect(banner.textContent).toContain("サンプル表示中");
    expect(screen.getByRole("heading", { level: 2, name: "ホタル" })).toBeTruthy();
    // 履歴保存・リモートUID照会・完了トーストは走らない
    expect(mocks.saveLastUidCalls).toBe(0);
    expect(mocks.lookupInputs).toHaveLength(0);
    expect(mocks.toastFn.success).not.toHaveBeenCalled();

    // 「自分のUIDを入力する」でサンプルを閉じて入力欄にフォーカスが戻る
    fireEvent.click(screen.getByTestId("sample-focus-uid"));
    expect(screen.queryByTestId("sample-build-banner")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("textbox"));

    // upstreamUnavailable エラー時にもサンプルボタンが出る
    mocks.lookupMode = "error";
    mocks.lookupError = { message: "ignored", data: { contentErrorCode: "public.serviceUnavailable" } };
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "800000003" } });
    submit();
    const errorTrySample = await screen.findByTestId("error-try-sample");
    fireEvent.click(errorTrySample);
    expect(await screen.findByTestId("sample-build-banner")).toBeTruthy();
    expect(screen.queryByTestId("lookup-error-panel")).toBeNull();
  });
});
