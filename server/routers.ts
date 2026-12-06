import { errorMessage } from "./content/errors";
import { contentDiagnosticsRouter } from "./content/diagnostics";
import { booleanSetting, previewAdmin } from "./_core/migrationRuntime";
import { languageSettingsRouter } from "./languageSettings";
import { withCatalogPresentation, withHistoryPresentation, withLookupPresentation, withPresentation } from "./content/presentation";
import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { DISPLAY_VARIANTS, isKnownDisplayKey, isKnownDisplayVariant } from "@shared/displayVariants";
import { characterReferenceCatalog, characterReferenceFor } from "./characterReference";
import { createTranslationFeedback, getLookupAnalyticsDashboard, listTranslationFeedback, recordLookupAnalyticsEvent, updateTranslationFeedbackStatus } from "./db";
import { lookupGameBuild } from "./gameProviders";
import { guideUpdateHistory } from "./guideUpdateHistory";
import { publishDisplaySettings, readAdminDisplaySettings, readPublicDisplaySettings } from "./displaySettings";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { clientIpFromRequest, rateLimitKeyForUid } from "./_core/rateLimit";
import { adminProcedure, createProcedureRateLimiter, enforceRateLimit, publicProcedure, router } from "./_core/trpc";
import { logFailure } from "./_core/safeLog";
import { contentManifest } from "./content/repository";
import { GLOSSARY_INPUTS, buildGlossaryDTO, buildGlossaryEntryDTO, buildGlossaryIndexDTO, glossaryCharacterIndex, type GlossaryGame } from "./content/glossary";
import { getSearchIndex } from "./searchIndex";
import type { GlossaryDTO, GlossaryIndexDTO } from "@shared/content/glossary";

// procedure 別のレート制限（設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md Phase 43(C)）。
// キャッシュヒットは区別しない。middleware は lookupGameBuild の前に走るため事前に判別できず、
// 事後にカウントを戻す方式は UID キャッシュの TTL を使った回避経路になる。
const lookupIpLimiter = createProcedureRateLimiter({ windowMs: 60_000, max: 20 });
const lookupUidLimiter = createProcedureRateLimiter({ windowMs: 60_000, max: 6 });
const feedbackIpLimiter = createProcedureRateLimiter({ windowMs: 10 * 60_000, max: 5 });

const LOOKUP_TOO_MANY_REQUESTS = errorMessage("public.busy");
const FEEDBACK_TOO_MANY_REQUESTS = errorMessage("public.feedbackBusy");

const isCalendarDate = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};

const analyticsFilterInput = z.object({
  game: z.enum(["hsr", "genshin", "zzz"]).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, errorMessage("admin.analyticsStartFormat")).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, errorMessage("admin.analyticsEndFormat")).optional(),
}).superRefine((input, ctx) => {
  if (input.startDate && !isCalendarDate(input.startDate)) {
    ctx.addIssue({ code: "custom", path: ["startDate"], message: errorMessage("admin.analyticsStartInvalid") });
  }
  if (input.endDate && !isCalendarDate(input.endDate)) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: errorMessage("admin.analyticsEndInvalid") });
  }
  if (input.startDate && input.endDate && input.startDate > input.endDate) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: errorMessage("admin.analyticsDateOrder") });
  }
});

const displayPublishInput = z.object({
  changes: z.array(z.object({ key: z.string().trim().min(1).max(64), variant: z.string().trim().min(1).max(32) }))
    .min(1)
    .max(DISPLAY_VARIANTS.length),
}).superRefine((input, ctx) => {
  const seen = new Set<string>();
  input.changes.forEach((change, index) => {
    if (!isKnownDisplayKey(change.key)) {
      ctx.addIssue({ code: "custom", path: ["changes", index, "key"], message: "Unknown display key" });
    } else if (!isKnownDisplayVariant(change.key, change.variant)) {
      ctx.addIssue({ code: "custom", path: ["changes", index, "variant"], message: "Unknown display variant" });
    }
    if (seen.has(change.key)) {
      ctx.addIssue({ code: "custom", path: ["changes", index, "key"], message: "Duplicate display key" });
    }
    seen.add(change.key);
  });
});

// 用語集はデプロイ単位で不変なので、ゲームごとに 1 回だけ組み立てる。
const glossaryCache = new Map<GlossaryGame, GlossaryDTO>();
function publicGlossary(game: GlossaryGame): GlossaryDTO {
  let dto = glossaryCache.get(game);
  if (!dto) {
    dto = buildGlossaryDTO(game, GLOSSARY_INPUTS[game], glossaryCharacterIndex(), contentManifest().contentRevision);
    glossaryCache.set(game, dto);
  }
  return dto;
}

const glossaryIndexCache = new Map<GlossaryGame, GlossaryIndexDTO>();
function publicGlossaryIndex(game: GlossaryGame): GlossaryIndexDTO {
  let indexDto = glossaryIndexCache.get(game);
  if (!indexDto) {
    indexDto = buildGlossaryIndexDTO(publicGlossary(game));
    glossaryIndexCache.set(game, indexDto);
  }
  return indexDto;
}

const startOfJst =(date: string) => new Date(`${date}T00:00:00.000+09:00`);
const endOfJst = (date: string) => new Date(`${date}T23:59:59.999+09:00`);

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  content: contentDiagnosticsRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  build: router({
    guideHistory: publicProcedure.query(() => withHistoryPresentation(guideUpdateHistory())),
    referenceCatalog: publicProcedure.query(() => withCatalogPresentation(characterReferenceCatalog())),
    reference: publicProcedure
      .input(z.object({ game: z.enum(["hsr", "genshin", "zzz"]), name: z.string().trim().min(1).max(80) }))
      .query(({ input }) => {
        const result = characterReferenceFor(input.game, input.name);
        if (!result) {
          throw new TRPCError({ code: "NOT_FOUND", message: errorMessage("public.catalogNotFound") });
        }
        return withPresentation(result);
      }),
    // 用語集（設計: docs/実装設計書_ゲーム内用語集の基盤_2026-11-15.md §4.7.1）。入力検証・回数制限は reference と同じ扱い。
    glossary: publicProcedure
      .input(z.object({ game: z.enum(["hsr", "genshin", "zzz"]) }))
      .query(({ input }) => publicGlossary(input.game)),
    glossaryIndex: publicProcedure
      .input(z.object({ game: z.enum(["hsr", "genshin", "zzz"]) }))
      .query(({ input }) => publicGlossaryIndex(input.game)),
    glossaryEntry: publicProcedure
      .input(z.object({ game: z.enum(["hsr", "genshin", "zzz"]), id: z.string().trim().min(1).max(80) }))
      .query(({ input }) => {
        const entry = buildGlossaryEntryDTO(publicGlossary(input.game), input.id);
        if (!entry) {
          throw new TRPCError({ code: "NOT_FOUND", message: errorMessage("public.catalogNotFound") });
        }
        return entry;
      }),
    // 横断クイック検索インデックス（設計: docs/実装設計書_UIUX改善Phase1-3_2026-12-03.md §3.3）。
    searchIndex: publicProcedure.query(() => getSearchIndex()),
    lookup: publicProcedure
      .input(z.object({ game: z.enum(["hsr", "genshin", "zzz"]), uid: z.string().trim().regex(/^\d{8,10}$/, errorMessage("public.uidInvalid")) }).superRefine(({ game, uid }, ctx) => {
        if (game !== "zzz" && !/^\d{9,10}$/.test(uid)) {
          ctx.addIssue({ code: "custom", path: ["uid"], message: errorMessage("public.uidForGameInvalid") });
        }
      }))
      .use(({ ctx, input, next }) => {
        enforceRateLimit(ctx, lookupIpLimiter, `lookup:ip:${clientIpFromRequest(ctx.req)}`, LOOKUP_TOO_MANY_REQUESTS);
        // UID は平文で持たない。ゲーム間でキーを共有しない。
        enforceRateLimit(ctx, lookupUidLimiter, `lookup:uid:${input.game}:${rateLimitKeyForUid(input.uid)}`, LOOKUP_TOO_MANY_REQUESTS);
        return next();
      })
      .query(async ({ input, ctx }) => {
        const result = await lookupGameBuild(input.game, input.uid);
        // 匿名のベストエフォート記録。照会の成否も応答時間も左右させない。
        // await を外すだけだと reject 時に unhandledRejection になるため、必ず catch を付けて捨てる。
        // timeout は付けない（待たない以上は無意味で、DB 側の接続も解放されない）。
        // 設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md §4 Phase 46-1
        if (!booleanSetting("API_MIGRATION_PREVIEW") || previewAdmin(ctx)) void recordLookupAnalyticsEvent(input.game, result.cached)
          .catch(error => logFailure("Analytics", "record_lookup_failed", error));
        return withLookupPresentation(result);
      }),
  }),

  languages: languageSettingsRouter,
  display: router({
    // 公開用。例外を投げず、取得できないときは全キー legacy を返す。照会分析は記録しない。
    settings: publicProcedure.query(() => readPublicDisplaySettings()),
    adminSettings: adminProcedure.query(async () => {
      try {
        return await readAdminDisplaySettings();
      } catch (error) {
        logFailure("DisplaySettings", "load_admin_failed", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.displayLoadFailed") });
      }
    }),
    publish: adminProcedure.input(displayPublishInput).mutation(async ({ input }) => {
      try {
        return await publishDisplaySettings(input.changes);
      } catch (error) {
        logFailure("DisplaySettings", "save_failed", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.displaySaveFailed") });
      }
    }),
  }),

  analytics: router({
    lookupDashboard: adminProcedure.input(analyticsFilterInput.optional()).query(async ({ input }) => {
      try {
        return await getLookupAnalyticsDashboard({
          game: input?.game,
          startAt: input?.startDate ? startOfJst(input.startDate) : undefined,
          endAt: input?.endDate ? endOfJst(input.endDate) : undefined,
        });
      } catch (error) {
        logFailure("Analytics", "load_dashboard_failed", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.analyticsUnavailable") });
      }
    }),
  }),

  feedback: router({
    submit: publicProcedure
      .input(z.object({
        feedbackType: z.enum(["mistranslation", "improvement", "other"]),
        locale: z.enum(["ja", "en", "zh-CN"]),
        pagePath: z.string().trim().max(255).regex(/^\/[a-zA-Z0-9/_-]*$/, "Invalid page path"),
        originalText: z.string().trim().max(800).optional(),
        suggestedText: z.string().trim().min(3).max(1000),
        notes: z.string().trim().max(2000).optional(),
      }))
      .use(({ ctx, next }) => {
        if (booleanSetting("API_MIGRATION_PREVIEW") && !previewAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "Migration preview: please use the current site." });
        enforceRateLimit(ctx, feedbackIpLimiter, `feedback:ip:${clientIpFromRequest(ctx.req)}`, FEEDBACK_TOO_MANY_REQUESTS);
        return next();
      })
      .mutation(async ({ input }) => {
        try {
          await createTranslationFeedback({
            feedbackType: input.feedbackType,
            locale: input.locale,
            pagePath: input.pagePath,
            originalText: input.originalText || null,
            suggestedText: input.suggestedText,
            notes: input.notes || null,
          });
          return { success: true } as const;
        } catch (error) {
          logFailure("Feedback", "store_failed", error);
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.feedbackSaveFailed") });
        }
      }),
    list: adminProcedure.query(async () => {
      try {
        return await listTranslationFeedback();
      } catch (error) {
        logFailure("Feedback", "list_failed", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.feedbackUnavailable") });
      }
    }),
    updateStatus: adminProcedure
      .input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "in_progress", "resolved"]) }))
      .mutation(async ({ input }) => {
        try {
          const updated = await updateTranslationFeedbackStatus(input.id, input.status);
          if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: errorMessage("admin.feedbackNotFound") });
          return { success: true } as const;
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          logFailure("Feedback", "update_failed", error);
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: errorMessage("admin.feedbackUpdateFailed") });
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
