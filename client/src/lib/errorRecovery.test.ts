import { describe, expect, it } from "vitest";
import { classifyLookupError, extractContentErrorCode } from "./errorRecovery";

function trpcError(contentErrorCode: string | null, message = "irrelevant text") {
  return { message, data: { contentErrorCode } };
}

describe("errorRecovery", () => {
  it("extracts data.contentErrorCode safely", () => {
    expect(extractContentErrorCode(null)).toBeNull();
    expect(extractContentErrorCode({ message: "fail" })).toBeNull();
    expect(extractContentErrorCode({ data: { contentErrorCode: "public.busy" } })).toBe("public.busy");
  });

  it("classifies profileNotFound and hsrNotFound using contentErrorCode regardless of message", () => {
    for (const code of ["public.profileNotFound", "public.hsrNotFound"]) {
      const plan = classifyLookupError(trpcError(code, "any message"), true);
      expect(plan).toEqual({
        kind: "profileNotFound",
        contentErrorCode: code,
        retryDelaySeconds: 0,
        showSetupGuide: true,
        showSampleHint: false,
      });
    }
  });

  it("classifies rate limit codes with fixed 30s delay", () => {
    for (const code of ["public.busy", "public.globalRateLimited"]) {
      const plan = classifyLookupError(trpcError(code), true);
      expect(plan.kind).toBe("rateLimited");
      expect(plan.retryDelaySeconds).toBe(30);
    }
  });

  it("classifies upstream unavailable codes with 5s delay and sample hint", () => {
    for (const code of [
      "public.unreachable",
      "public.serviceUnavailable",
      "public.profileUnavailable",
      "public.mihomoUnavailable",
      "public.enkaBadResponse",
      "public.enkaUnreachable",
      "public.finalUnavailable",
    ]) {
      const plan = classifyLookupError(trpcError(code), true);
      expect(plan.kind).toBe("upstreamUnavailable");
      expect(plan.retryDelaySeconds).toBe(5);
      expect(plan.showSampleHint).toBe(true);
    }
  });

  it("classifies offline state when navigator is offline and no recognized server error code exists", () => {
    expect(classifyLookupError(new TypeError("Failed to fetch"), false)).toEqual({
      kind: "offline",
      contentErrorCode: null,
      retryDelaySeconds: 0,
      showSetupGuide: false,
      showSampleHint: false,
    });
  });

  it("falls back to generic recovery when online with unknown error", () => {
    expect(classifyLookupError({ message: "unknown" }, true)).toEqual({
      kind: "generic",
      contentErrorCode: null,
      retryDelaySeconds: 0,
      showSetupGuide: false,
      showSampleHint: false,
    });
  });
});
