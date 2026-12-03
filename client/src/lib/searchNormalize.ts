const MIDDLE_DOT_OR_SPACE_RE = /[\s・\u30fb\u00b7]+/g;
const KATAKANA_RE = /[\u30a1-\u30f6]/g;

/**
 * 検索クエリ・検索対象テキストの表記ゆれを吸収して正規化する。
 * - NFKC（全角英数→半角、半角カタカナ→全角カタカナ等）
 * - 小文字化
 * - カタカナ→ひらがな
 * - 空白および中黒（・）の除去
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(KATAKANA_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(MIDDLE_DOT_OR_SPACE_RE, "");
}

export function matchesSearchQuery(
  candidates: readonly (string | null | undefined)[],
  query: string,
): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  return candidates.some(
    (candidate) => Boolean(candidate) && normalizeSearchText(candidate!).includes(needle),
  );
}
