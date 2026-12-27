import { COOKIE_NAME } from "@shared/const";
import { parseCookie as parseCookieHeader } from "cookie";
import { createHash, randomBytes } from "crypto";
import { sql } from "drizzle-orm";
import type { Express, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import * as db from "../db";
import { OAUTH_BODY_LIMIT_BYTES, readBoundedText } from "./boundedBody";
import { getSessionCookieOptions } from "./cookies";
import { applyRetryAfter, clientIpFromRequest, createRateLimiter } from "./rateLimit";
import { logFailure } from "./safeLog";

const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_URL = "https://api.github.com/user";
const GITHUB_API_VERSION = "2022-11-28";
const ADMIN_SESSION_ISSUER = "hoyoverse-builder-api";
const ADMIN_SESSION_AUDIENCE = "hoyoverse-builder-admin";
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12;
const ADMIN_SESSION_TTL_MS = ADMIN_SESSION_TTL_SECONDS * 1000;
const ADMIN_BEARER_TTL_SECONDS = 60 * 60;
const OAUTH_STATE_COOKIE = "github_admin_oauth_state";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const ADMIN_EXCHANGE_CODE_TTL_MS = 2 * 60 * 1000;
const exchangeLimiter = createRateLimiter({ windowMs: 60_000, max: 10 });
const DEFAULT_ADMIN_FRONTEND_URL = "https://sitar-sitar.github.io/hoyoverse-builder";

type GitHubUser = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
};

type AdminSessionClaims = {
  githubId: string;
  login: string;
  name?: string;
  avatarUrl?: string;
  role: "admin";
};

type OAuthStateCookie = {
  nonce: string;
  returnTo: string;
};

type AdminExchangeRecord = {
  githubId: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
};

export function parseAdminGitHubIds(raw = process.env.ADMIN_GITHUB_IDS ?? "") {
  return new Set(
    raw
      .split(/[\s,]+/)
      .map(value => value.trim())
      .filter(value => /^\d+$/.test(value)),
  );
}

export function hasGitHubAdminAllowlist() {
  return parseAdminGitHubIds().size > 0;
}

export function isGitHubAdminIdAllowed(githubId: string | number) {
  return parseAdminGitHubIds().has(String(githubId));
}

export function isGitHubAdminOpenIdAllowed(openId: string) {
  if (!openId.startsWith("github:")) return false;
  return isGitHubAdminIdAllowed(openId.slice("github:".length));
}

export function sanitizeAdminReturnPath(value: unknown) {
  if (typeof value !== "string") return "/admin";
  if (value === "/admin") return value;
  if (!value.startsWith("/admin/")) return "/admin";
  if (value.includes("..") || value.includes("\\") || value.startsWith("//")) return "/admin";
  return value;
}

function getAdminSessionSecret() {
  const raw = process.env.ADMIN_SESSION_SECRET ?? process.env.JWT_SECRET ?? "";
  if (raw.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET (or JWT_SECRET) must be at least 32 characters");
  }
  return new TextEncoder().encode(raw);
}

function getMissingConfiguration() {
  const missing: string[] = [];
  if (!process.env.GITHUB_APP_CLIENT_ID) missing.push("GITHUB_APP_CLIENT_ID");
  if (!process.env.GITHUB_APP_CLIENT_SECRET) missing.push("GITHUB_APP_CLIENT_SECRET");
  if (!hasGitHubAdminAllowlist()) missing.push("ADMIN_GITHUB_IDS");
  const sessionSecret = process.env.ADMIN_SESSION_SECRET ?? process.env.JWT_SECRET ?? "";
  if (sessionSecret.length < 32) missing.push("ADMIN_SESSION_SECRET");
  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
  return missing;
}

function getForwardedProtocol(req: Request) {
  const forwarded = req.headers["x-forwarded-proto"];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0];
  return value?.trim() || req.protocol || "https";
}

function getCallbackUrl(req: Request) {
  const configured = process.env.GITHUB_APP_CALLBACK_URL?.trim();
  if (configured) return configured;
  return `${getForwardedProtocol(req)}://${req.get("host")}/api/auth/github/callback`;
}

function getFrontendUrl(returnTo: string) {
  const base = (process.env.ADMIN_FRONTEND_URL?.trim() || DEFAULT_ADMIN_FRONTEND_URL).replace(/\/$/, "");
  return `${base}${sanitizeAdminReturnPath(returnTo)}`;
}

function encodeStateCookie(value: OAuthStateCookie) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeStateCookie(value: string | undefined): OAuthStateCookie | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.nonce !== "string" || typeof parsed.returnTo !== "string") return null;
    return { nonce: parsed.nonce, returnTo: sanitizeAdminReturnPath(parsed.returnTo) };
  } catch {
    return null;
  }
}

function getOAuthStateCookieOptions(req: Request) {
  const sessionOptions = getSessionCookieOptions(req);
  return {
    ...sessionOptions,
    sameSite: "lax" as const,
    maxAge: OAUTH_STATE_TTL_MS,
  };
}

function hashExchangeCode(code: string) {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

async function createAdminExchangeCode(user: GitHubUser) {
  const database = await db.getDb();
  if (!database) throw new Error("Administrator exchange-code storage is unavailable");

  const code = randomBytes(32).toString("base64url");
  const codeHash = hashExchangeCode(code);
  const expiresAt = new Date(Date.now() + ADMIN_EXCHANGE_CODE_TTL_MS);

  await database.execute(sql`
    INSERT INTO admin_auth_exchange_codes
      (codeHash, githubId, login, name, avatarUrl, expiresAt, createdAt)
    VALUES
      (${codeHash}, ${String(user.id)}, ${user.login}, ${user.name}, ${user.avatar_url}, ${expiresAt}, NOW())
  `);

  // Keep the table bounded without relying on a background worker.
  await database.execute(sql`
    DELETE FROM admin_auth_exchange_codes
    WHERE expiresAt < DATE_SUB(NOW(), INTERVAL 1 DAY)
       OR usedAt < DATE_SUB(NOW(), INTERVAL 1 DAY)
  `);

  return code;
}

async function consumeAdminExchangeCode(code: string): Promise<AdminExchangeRecord | null> {
  const database = await db.getDb();
  if (!database) throw new Error("Administrator exchange-code storage is unavailable");

  const codeHash = hashExchangeCode(code);
  const queryResult = await database.execute(sql`
    SELECT githubId, login, name, avatarUrl
    FROM admin_auth_exchange_codes
    WHERE codeHash = ${codeHash}
      AND usedAt IS NULL
      AND expiresAt >= NOW()
    LIMIT 1
  `);
  const rows = (queryResult as unknown as [Array<AdminExchangeRecord>, unknown])[0];
  const record = rows?.[0];
  if (!record) return null;

  const updateResult = await database.execute(sql`
    UPDATE admin_auth_exchange_codes
    SET usedAt = NOW()
    WHERE codeHash = ${codeHash}
      AND usedAt IS NULL
      AND expiresAt >= NOW()
  `);
  const updateHeader = (updateResult as unknown as [{ affectedRows?: number }, unknown])[0];
  if (Number(updateHeader?.affectedRows ?? 0) !== 1) return null;

  return record;
}

async function signAdminSessionToken(claims: AdminSessionClaims, ttlSeconds: number) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ADMIN_SESSION_ISSUER)
    .setAudience(ADMIN_SESSION_AUDIENCE)
    .setSubject(`github:${claims.githubId}`)
    .setIssuedAt()
    .setJti(randomBytes(16).toString("hex"))
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getAdminSessionSecret());
}

async function createAdminSessionToken(user: GitHubUser, ttlSeconds = ADMIN_SESSION_TTL_SECONDS) {
  return signAdminSessionToken({
    githubId: String(user.id),
    login: user.login,
    name: user.name ?? undefined,
    avatarUrl: user.avatar_url ?? undefined,
    role: "admin",
  }, ttlSeconds);
}

async function createAdminBearerToken(record: AdminExchangeRecord) {
  return signAdminSessionToken({
    githubId: record.githubId,
    login: record.login,
    name: record.name ?? undefined,
    avatarUrl: record.avatarUrl ?? undefined,
    role: "admin",
  }, ADMIN_BEARER_TTL_SECONDS);
}

/** 検証する候補を Cookie → Bearer の順に返す（空は除く）。設計: docs/修正設計書_外部コードレビュー対応3件_2026-12-13.md §4.2 */
function getSessionTokenCandidates(req: Request): string[] {
  const candidates: string[] = [];
  const cookieToken = parseCookieHeader(req.headers.cookie ?? "")[COOKIE_NAME];
  if (cookieToken) candidates.push(cookieToken);

  const authorization = req.headers.authorization;
  if (authorization?.startsWith("Bearer ")) {
    const bearerToken = authorization.slice("Bearer ".length).trim();
    if (bearerToken) candidates.push(bearerToken);
  }
  return candidates;
}

async function verifyAdminSessionToken(token: string) {
  const { payload } = await jwtVerify(token, getAdminSessionSecret(), {
    algorithms: ["HS256"],
    issuer: ADMIN_SESSION_ISSUER,
    audience: ADMIN_SESSION_AUDIENCE,
  });

  const githubId = typeof payload.githubId === "string" ? payload.githubId : "";
  const login = typeof payload.login === "string" ? payload.login : "";
  const role = payload.role;
  if (!githubId || !login || role !== "admin" || !isGitHubAdminIdAllowed(githubId)) return null;

  return {
    githubId,
    login,
    name: typeof payload.name === "string" ? payload.name : undefined,
    avatarUrl: typeof payload.avatarUrl === "string" ? payload.avatarUrl : undefined,
  };
}

export async function authenticateGitHubAdminRequest(req: Request) {
  const candidates = getSessionTokenCandidates(req);
  if (candidates.length === 0 || !hasGitHubAdminAllowlist()) return null;

  // 最初に検証を通った候補だけを使う。失敗（例外・null）は次の候補へ進む。
  let claims: Awaited<ReturnType<typeof verifyAdminSessionToken>> = null;
  for (const token of candidates) {
    try {
      claims = await verifyAdminSessionToken(token);
    } catch {
      claims = null;
    }
    if (claims) break;
  }
  if (!claims) return null;

  try {

    const openId = `github:${claims.githubId}`;
    let user = await db.getUserByOpenId(openId);
    if (!user || user.role !== "admin") {
      await db.upsertUser({
        openId,
        name: claims.name || claims.login,
        email: null,
        loginMethod: "github",
        role: "admin",
        lastSignedIn: new Date(),
      });
      user = await db.getUserByOpenId(openId);
    }

    return user ?? null;
  } catch {
    return null;
  }
}

/**
 * GitHub との各通信は fetch 開始から JSON 本文の読取完了まで5秒で打ち切る。再送はしない。
 * 本文は1 MiBまで（超過は oauth_upstream_failed）。
 * 設計: docs/修正設計書_運用安定化と保守性改善_2026-10-19.md §5.3、docs/修正設計書_セキュリティ残課題P2P3_2026-10-20.md §5.5
 */
export const OAUTH_REQUEST_TIMEOUT_MS = 5_000;

export type OAuthFailureReason = "oauth_timeout" | "oauth_upstream_failed";

export class OAuthRequestError extends Error {
  constructor(readonly reason: OAuthFailureReason) {
    super(reason);
    this.name = "OAuthRequestError";
  }
}

async function requestGitHubJson(url: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OAUTH_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new OAuthRequestError("oauth_upstream_failed");
    }
    return JSON.parse(await readBoundedText(response, { maxBytes: OAUTH_BODY_LIMIT_BYTES }));
  } catch (error) {
    if (controller.signal.aborted) throw new OAuthRequestError("oauth_timeout");
    if (error instanceof OAuthRequestError) throw error;
    throw new OAuthRequestError("oauth_upstream_failed");
  } finally {
    clearTimeout(timeout);
  }
}

export async function exchangeCodeForToken(code: string, callbackUrl: string) {
  const payload = await requestGitHubJson(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: process.env.GITHUB_APP_CLIENT_ID,
      client_secret: process.env.GITHUB_APP_CLIENT_SECRET,
      code,
      redirect_uri: callbackUrl,
    }),
  }) as { access_token?: string } | null;
  if (!payload?.access_token) throw new OAuthRequestError("oauth_upstream_failed");
  return payload.access_token;
}

export async function fetchGitHubUser(accessToken: string) {
  const user = await requestGitHubJson(GITHUB_USER_URL, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION,
      "User-Agent": "hoyoverse-builder-admin",
    },
  }) as Partial<GitHubUser> | null;
  if (!user || !Number.isSafeInteger(user.id) || typeof user.login !== "string") {
    throw new OAuthRequestError("oauth_upstream_failed");
  }
  return user as GitHubUser;
}

export function registerGitHubAdminAuthRoutes(app: Express) {
  app.get("/api/auth/github", (req: Request, res: Response) => {
    const missing = getMissingConfiguration();
    if (missing.length) {
      res.status(503).json({ error: "GitHub admin authentication is not configured", missing });
      return;
    }

    const nonce = randomBytes(32).toString("base64url");
    const returnTo = sanitizeAdminReturnPath(req.query.returnTo);
    res.cookie(OAUTH_STATE_COOKIE, encodeStateCookie({ nonce, returnTo }), getOAuthStateCookieOptions(req));

    const authorizeUrl = new URL(GITHUB_AUTHORIZE_URL);
    authorizeUrl.searchParams.set("client_id", process.env.GITHUB_APP_CLIENT_ID!);
    authorizeUrl.searchParams.set("redirect_uri", getCallbackUrl(req));
    authorizeUrl.searchParams.set("state", nonce);
    res.redirect(302, authorizeUrl.toString());
  });

  app.post("/api/auth/github/exchange", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");

    // 交換コードは 32 バイト乱数・ハッシュ保存・単回使用・短 TTL なので総当たりは成立しない。
    // ここでの上限は DB 照合の負荷を抑えるためのもの（設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md Phase 43(D)）。
    const verdict = exchangeLimiter.consume(clientIpFromRequest(req));
    if (!verdict.allowed) {
      applyRetryAfter(res, verdict.retryAfterSeconds);
      res.status(429).json({ error: "Too Many Requests" });
      return;
    }

    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
      res.status(400).json({ error: "Invalid administrator exchange code" });
      return;
    }

    try {
      const record = await consumeAdminExchangeCode(code);
      if (!record) {
        res.status(401).json({ error: "Administrator exchange code is invalid, expired, or already used" });
        return;
      }
      if (!isGitHubAdminIdAllowed(record.githubId)) {
        res.status(403).json({ error: "This GitHub account is not an administrator" });
        return;
      }

      const token = await createAdminBearerToken(record);
      res.status(200).json({ token, expiresIn: ADMIN_BEARER_TTL_SECONDS });
    } catch (error) {
      logFailure("GitHubAdminAuth", "exchange_failed", error);
      res.status(503).json({ error: "Administrator token exchange is unavailable" });
    }
  });

  app.get("/api/auth/github/callback", async (req: Request, res: Response) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const stateCookie = decodeStateCookie(parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE]);
    res.clearCookie(OAUTH_STATE_COOKIE, { ...getOAuthStateCookieOptions(req), maxAge: -1 });

    if (!code || !state || !stateCookie || stateCookie.nonce !== state) {
      res.status(403).json({ error: "Invalid GitHub OAuth state" });
      return;
    }

    try {
      const callbackUrl = getCallbackUrl(req);
      const accessToken = await exchangeCodeForToken(code, callbackUrl);
      const githubUser = await fetchGitHubUser(accessToken);

      if (!isGitHubAdminIdAllowed(githubUser.id)) {
        res.status(403).json({ error: "This GitHub account is not an administrator" });
        return;
      }

      const openId = `github:${githubUser.id}`;
      await db.upsertUser({
        openId,
        name: githubUser.name || githubUser.login,
        email: null,
        loginMethod: "github",
        role: "admin",
        lastSignedIn: new Date(),
      });
      const storedUser = await db.getUserByOpenId(openId);
      if (!storedUser) {
        res.status(503).json({ error: "Administrator database storage is unavailable" });
        return;
      }

      // Keep the existing HttpOnly cookie for same-browser compatibility, but
      // also mint a one-time exchange code for Safari/ITP environments where
      // cross-site cookies from the API origin cannot be sent back by github.io.
      const sessionToken = await createAdminSessionToken(githubUser);
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ADMIN_SESSION_TTL_MS });

      const exchangeCode = await createAdminExchangeCode(githubUser);
      const frontendUrl = new URL(getFrontendUrl(stateCookie.returnTo));
      frontendUrl.hash = new URLSearchParams({ admin_exchange_code: exchangeCode }).toString();
      res.redirect(302, frontendUrl.toString());
    } catch (error) {
      // code/state/token・URL・上流本文・例外オブジェクトはログへ出さない。固定理由コードだけを残す。
      const reason: OAuthFailureReason = error instanceof OAuthRequestError ? error.reason : "oauth_upstream_failed";
      console.error(`[GitHub Admin Auth] Callback failed: ${reason}`);
      res.status(502).json({ error: "GitHub administrator authentication failed" });
    }
  });
}
