import { describe, expect, it, vi } from "vitest";
import { createTRPCClient, httpBatchLink, splitLink, TRPCClientError } from "@trpc/client";
import { QueryClient } from "@tanstack/react-query";
import superjson from "superjson";
import { safeTrpcFetch } from "./safeTrpcFetch";
import type { AppRouter } from "../../../server/routers";

/** 設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md §4 Phase 45-2 */

const html = (status: number) => new Response("<!DOCTYPE html><title>Bad Gateway</title>", {
  status,
  headers: { "content-type": "text/html" },
});

describe("safeTrpcFetch", () => {
  it("HTML の 502 は読めるメッセージで throw する（擬似エンベロープを作らない）", async () => {
    await expect(safeTrpcFetch("https://example.test/api/trpc/build.lookup", undefined, async () => html(502)))
      .rejects.toThrow("照会サービスが一時的に応答していません。1〜2分後にもう一度お試しください。");
  });

  it("HTML の 404 は利用者の入力を疑うメッセージで throw する", async () => {
    await expect(safeTrpcFetch("https://example.test/api/trpc/build.lookup", undefined, async () => html(404)))
      .rejects.toThrow("照会リクエストを処理できませんでした。UIDと公開設定をご確認ください。");
  });

  it("fetch 自体が失敗したときは通信環境を案内する", async () => {
    await expect(safeTrpcFetch("https://example.test/api/trpc/build.lookup", undefined, async () => { throw new Error("network"); }))
      .rejects.toThrow("照会サービスへ接続できませんでした。通信環境を確認して再試行してください。");
  });

  it("JSON 応答は無加工でそのまま返す", async () => {
    const original = new Response(JSON.stringify([{ result: { data: { json: null } } }]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    const returned = await safeTrpcFetch("https://example.test/api/trpc/build.guideHistory", undefined, async () => original);
    expect(returned).toBe(original);
  });

  it("tRPC 由来の JSON の 429 も加工せずに通す", async () => {
    const original = new Response(JSON.stringify([{ error: { json: { data: { code: "TOO_MANY_REQUESTS" } } } }]), {
      status: 429,
      headers: { "content-type": "application/json" },
    });
    const returned = await safeTrpcFetch("https://example.test/api/trpc/build.lookup", undefined, async () => original);
    expect(returned).toBe(original);
  });

  it("credentials: include を必ず付ける（既存挙動）", async () => {
    const implementation = vi.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    await safeTrpcFetch("https://example.test/api/trpc/build.guideHistory", { method: "POST" }, implementation as unknown as typeof fetch);
    expect(implementation.mock.calls[0][1]).toMatchObject({ method: "POST", credentials: "include" });
  });

  it("timeoutMs 未指定では AbortSignal を自動付与しない（UID 照会を打ち切らない）", async () => {
    const implementation = vi.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    await safeTrpcFetch("https://example.test/api/trpc/build.lookup", { method: "POST" }, implementation as unknown as typeof fetch);
    expect(implementation.mock.calls[0][1]?.signal).toBeUndefined();
  });

  it("timeoutMs 指定時にタイムアウトすると用語集専用メッセージで reject する", async () => {
    const implementation = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError"));
      }, { once: true });
    }));
    await expect(
      safeTrpcFetch("https://example.test/api/trpc/build.glossaryIndex", undefined, implementation as unknown as typeof fetch, { timeoutMs: 10 }),
    ).rejects.toThrow("用語集の読み込みがタイムアウトしました。通信環境を確認して再試行してください。");
  });

  // 設計: docs/修正設計書_外部コードレビュー対応3件_2026-12-13.md §4.3 / §7.2 #6
  const abortingImplementation = () => vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    const rejectWithAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
    if (init?.signal?.aborted) rejectWithAbort();
    init?.signal?.addEventListener("abort", rejectWithAbort, { once: true });
  }));

  it("timeoutMs 指定でも、呼び出し元の中断はタイムアウトの文言に変えず AbortError のまま投げる", async () => {
    const controller = new AbortController();
    const implementation = abortingImplementation();
    const promise = safeTrpcFetch(
      "https://example.test/api/trpc/build.glossaryIndex",
      { signal: controller.signal },
      implementation as unknown as typeof fetch,
      { timeoutMs: 10_000 },
    );
    controller.abort();
    const error = await promise.then(() => null, (cause: unknown) => cause);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).name).toBe("AbortError");
    expect((error as Error).message).not.toContain("タイムアウト");
  });

  it("timeoutMs 未指定でも、呼び出し元の中断は接続失敗の文言に変えず AbortError のまま投げる", async () => {
    const controller = new AbortController();
    const implementation = abortingImplementation();
    const promise = safeTrpcFetch(
      "https://example.test/api/trpc/build.lookup",
      { signal: controller.signal },
      implementation as unknown as typeof fetch,
    );
    controller.abort();
    const error = await promise.then(() => null, (cause: unknown) => cause);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).name).toBe("AbortError");
    expect((error as Error).message).not.toContain("接続できませんでした");
  });

  it("タイムアウトと呼び出し元の中断が両方起きたときはタイムアウトの文言を優先する", async () => {
    const timeoutController = new AbortController();
    timeoutController.abort(new DOMException("Timed out", "TimeoutError"));
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeoutController.signal);
    try {
      const callerController = new AbortController();
      callerController.abort();
      await expect(
        safeTrpcFetch(
          "https://example.test/api/trpc/build.glossaryIndex",
          { signal: callerController.signal },
          abortingImplementation() as unknown as typeof fetch,
          { timeoutMs: 10_000 },
        ),
      ).rejects.toThrow("用語集の読み込みがタイムアウトしました。通信環境を確認して再試行してください。");
    } finally {
      timeoutSpy.mockRestore();
    }
  });
});

describe("httpBatchLink との組み合わせ", () => {
  const clientWith = (implementation: typeof fetch) => createTRPCClient<AppRouter>({
    links: [httpBatchLink({
      url: "http://localhost/api/trpc",
      transformer: superjson,
      methodOverride: "POST",
      fetch: (input, init) => safeTrpcFetch(input, init, implementation),
    })],
  });

  it("単一リクエストの HTML 502 が読めるメッセージになる", async () => {
    const client = clientWith((async () => html(502)) as unknown as typeof fetch);
    const error = await client.build.guideHistory.query().then(() => null, (cause: unknown) => cause);

    expect(error).toBeInstanceOf(TRPCClientError);
    expect((error as TRPCClientError<AppRouter>).message).toContain("一時的に応答していません");
  });

  it("2 件以上のバッチでも全 operation に同じエラーが届き、件数が一致する", async () => {
    const implementation = vi.fn().mockImplementation(async () => html(502));
    const client = clientWith(implementation as unknown as typeof fetch);

    const results = await Promise.allSettled([
      client.build.guideHistory.query(),
      client.build.referenceCatalog.query(),
      client.display.settings.query(),
    ]);

    // 1 リクエストへまとめられ、3 件すべてが同じ理由で失敗する。
    expect(implementation).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(3);
    for (const result of results) {
      expect(result.status).toBe("rejected");
      const reason = (result as PromiseRejectedResult).reason;
      expect(reason).toBeInstanceOf(TRPCClientError);
      expect((reason as TRPCClientError<AppRouter>).message).toContain("一時的に応答していません");
    }
  });

  it("ネットワーク断でもバッチ全体が読めるメッセージで失敗する", async () => {
    const client = clientWith((async () => { throw new Error("network"); }) as unknown as typeof fetch);

    const results = await Promise.allSettled([
      client.build.guideHistory.query(),
      client.display.settings.query(),
    ]);

    for (const result of results) {
      expect(result.status).toBe("rejected");
      expect(String((result as PromiseRejectedResult).reason.message)).toContain("接続できませんでした");
    }
  });

  it("splitLink により用語集クエリは通常バッチと分離され、用語集だけ 10 秒タイムアウトになる", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const implementation = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("build.glossaryIndex")) {
        return new Response(JSON.stringify([{ result: { data: { json: { entries: [] } } } }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify([{ result: { data: { json: { currentBaseline: "2026-08-18" } } } }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    try {
      const glossaryPaths = new Set(["build.glossary", "build.glossaryIndex", "build.glossaryEntry"]);
      const client = createTRPCClient<AppRouter>({
        links: [
          splitLink({
            condition: (op) => glossaryPaths.has(op.path),
            true: httpBatchLink({
              url: "http://localhost/api/trpc",
              transformer: superjson,
              methodOverride: "POST",
              fetch: (input, init) => safeTrpcFetch(input, init, implementation as unknown as typeof fetch, { timeoutMs: 10_000 }),
            }),
            false: httpBatchLink({
              url: "http://localhost/api/trpc",
              transformer: superjson,
              methodOverride: "POST",
              fetch: (input, init) => safeTrpcFetch(input, init, implementation as unknown as typeof fetch),
            }),
          }),
        ],
      });

      await Promise.all([
        client.build.glossaryIndex.query({ game: "hsr" }),
        client.build.guideHistory.query(),
      ]);

      expect(implementation).toHaveBeenCalledTimes(2);
      expect(timeoutSpy).toHaveBeenCalledTimes(1);
      expect(timeoutSpy).toHaveBeenCalledWith(10_000);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("用語集のタイムアウト(10s) + retry: 1 はフェイクタイマーで25秒以内にエラーへ遷移する", async () => {
    vi.useFakeTimers();
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), ms);
      return controller.signal;
    });

    try {
      const implementation = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError"));
        }, { once: true });
      }));
      const queryClient = new QueryClient();
      const promise = queryClient.fetchQuery({
        queryKey: ["glossaryIndex", "hsr"],
        retry: 1,
        retryDelay: 1000,
        queryFn: () => safeTrpcFetch(
          "http://localhost/api/trpc/build.glossaryIndex",
          { method: "POST" },
          implementation as unknown as typeof fetch,
          { timeoutMs: 10_000 },
        ),
      });
      const settled = promise.then(
        () => ({ ok: true as const }),
        (error: unknown) => ({ ok: false as const, message: error instanceof Error ? error.message : String(error) }),
      );

      // 1回目 10s + 再試行待機 1s + 2回目 10s = 21s (< 25s)
      await vi.advanceTimersByTimeAsync(25_000);
      const outcome = await settled;
      expect(implementation).toHaveBeenCalledTimes(2);
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) {
        expect(outcome.message).toBe("用語集の読み込みがタイムアウトしました。通信環境を確認して再試行してください。");
      }
      queryClient.clear();
    } finally {
      timeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
