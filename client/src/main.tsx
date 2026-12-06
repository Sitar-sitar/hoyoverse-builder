import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from '@shared/const';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, splitLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { startLogin } from "./const";
import {
  consumeAdminExchangeCodeFromLocation,
  getAdminBearerToken,
  setAdminBearerToken,
} from "./lib/adminSession";
import { safeTrpcFetch } from "./lib/safeTrpcFetch";
import "./index.css";

const queryClient = new QueryClient();
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const trpcUrl = `${apiBaseUrl}/api/trpc`;

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  startLogin();
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const GLOSSARY_PATHS = new Set(["build.glossary", "build.glossaryIndex", "build.glossaryEntry"]);
const GLOSSARY_TIMEOUT_MS = 10_000;

const sharedBatchLinkOptions = {
  url: trpcUrl,
  maxItems: 20, // Keep batches within the server resource limit.
  transformer: superjson,
  // query も POST で送る。UID は利用者のゲームアカウント識別子であり、GET のクエリ文字列に載せると
  // CDN・プロキシ・アクセスログ・ブラウザ履歴へ残るため（設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md Phase 42）。
  // サーバー側は createExpressMiddleware の allowMethodOverride: true で受ける。
  methodOverride: "POST" as const,
  headers() {
    // Safari/ITP fallback: the GitHub callback provides a one-time exchange
    // code in the URL fragment. It is exchanged for a short-lived Bearer
    // token before React renders, so cross-site cookies are not required.
    const adminToken = getAdminBearerToken();
    if (adminToken) return { Authorization: `Bearer ${adminToken}` };
    return {};
  },
};

const trpcClient = trpc.createClient({
  links: [
    splitLink({
      condition: (op) => GLOSSARY_PATHS.has(op.path),
      true: httpBatchLink({
        ...sharedBatchLinkOptions,
        fetch(input, init) {
          return safeTrpcFetch(input, init, fetch, { timeoutMs: GLOSSARY_TIMEOUT_MS });
        },
      }),
      false: httpBatchLink({
        ...sharedBatchLinkOptions,
        fetch(input, init) {
          return safeTrpcFetch(input, init);
        },
      }),
    }),
  ],
});

async function bootstrapAdminSession() {
  const exchangeCode = consumeAdminExchangeCodeFromLocation();
  if (!exchangeCode) return;

  try {
    const response = await fetch(`${apiBaseUrl}/api/auth/github/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: exchangeCode }),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Admin session exchange failed: ${response.status}`);
    }

    const payload = await response.json() as { token?: string };
    if (!payload.token) throw new Error("Admin session exchange returned no token");
    setAdminBearerToken(payload.token);
  } catch (error) {
    console.error("[Admin Auth] Failed to exchange one-time code", error);
  }
}

async function bootstrap() {
  await bootstrapAdminSession();

  createRoot(document.getElementById("root")!).render(
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

void bootstrap();
