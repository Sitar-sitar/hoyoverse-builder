export type ErrorRecoveryKind =
  | "offline"
  | "profileNotFound"
  | "rateLimited"
  | "upstreamUnavailable"
  | "generic";

export interface ErrorRecoveryPlan {
  kind: ErrorRecoveryKind;
  contentErrorCode: string | null;
  retryDelaySeconds: number;
  showSetupGuide: boolean;
  showSampleHint: boolean;
}

export function extractContentErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const data = (error as { data?: unknown }).data;
  if (!data || typeof data !== "object") return null;
  const code = (data as { contentErrorCode?: unknown }).contentErrorCode;
  return typeof code === "string" ? code : null;
}

const PROFILE_NOT_FOUND_CODES = new Set([
  "public.profileNotFound",
  "public.hsrNotFound",
]);

const RATE_LIMITED_CODES = new Set([
  "public.busy",
  "public.globalRateLimited",
]);

const UPSTREAM_UNAVAILABLE_CODES = new Set([
  "public.unreachable",
  "public.serviceUnavailable",
  "public.profileUnavailable",
  "public.mihomoUnavailable",
  "public.enkaBadResponse",
  "public.enkaUnreachable",
  "public.finalUnavailable",
]);

export function classifyLookupError(error: unknown, isOnline = true): ErrorRecoveryPlan {
  const code = extractContentErrorCode(error);

  if (code && PROFILE_NOT_FOUND_CODES.has(code)) {
    return {
      kind: "profileNotFound",
      contentErrorCode: code,
      retryDelaySeconds: 0,
      showSetupGuide: true,
      showSampleHint: false,
    };
  }

  if (code && RATE_LIMITED_CODES.has(code)) {
    return {
      kind: "rateLimited",
      contentErrorCode: code,
      retryDelaySeconds: 30,
      showSetupGuide: false,
      showSampleHint: false,
    };
  }

  if (code && UPSTREAM_UNAVAILABLE_CODES.has(code)) {
    return {
      kind: "upstreamUnavailable",
      contentErrorCode: code,
      retryDelaySeconds: 5,
      showSetupGuide: false,
      showSampleHint: true,
    };
  }

  if (!isOnline) {
    return {
      kind: "offline",
      contentErrorCode: code,
      retryDelaySeconds: 0,
      showSetupGuide: false,
      showSampleHint: false,
    };
  }

  return {
    kind: "generic",
    contentErrorCode: code,
    retryDelaySeconds: 0,
    showSetupGuide: false,
    showSampleHint: false,
  };
}
