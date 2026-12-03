const PREVIEW_PARAM = "preview";

export type PreviewHistoryState = Record<string, unknown> & {
  previewPushed?: boolean;
};

function asPlainRecord(state: unknown): Record<string, unknown> {
  if (!state || typeof state !== "object" || Array.isArray(state)) return {};
  return state as Record<string, unknown>;
}

export function readPreviewParam(search: string): string | null {
  const value = new URLSearchParams(search).get(PREVIEW_PARAM);
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildUrlWithPreview(href: string, previewName: string | null): string {
  const url = new URL(href);
  const trimmed = previewName?.trim() ?? "";
  if (trimmed) {
    url.searchParams.set(PREVIEW_PARAM, trimmed);
  } else {
    url.searchParams.delete(PREVIEW_PARAM);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function isPreviewPushedState(state: unknown): boolean {
  return Boolean(state && typeof state === "object" && (state as PreviewHistoryState).previewPushed === true);
}

export function pushPreviewHistory(memberName: string) {
  if (typeof window === "undefined") return;
  const nextUrl = buildUrlWithPreview(window.location.href, memberName);
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;
  const nextState: PreviewHistoryState = {
    ...asPlainRecord(window.history.state),
    previewPushed: true,
  };
  window.history.pushState(nextState, "", nextUrl);
}

export function stripPreviewParamFromUrl() {
  if (typeof window === "undefined") return;
  const nextUrl = buildUrlWithPreview(window.location.href, null);
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;
  const state = { ...asPlainRecord(window.history.state) };
  delete state.previewPushed;
  window.history.replaceState(state, "", nextUrl);
}

export function closePreviewHistory() {
  if (typeof window === "undefined") return;
  if (isPreviewPushedState(window.history.state)) {
    window.history.back();
    return;
  }
  stripPreviewParamFromUrl();
}
