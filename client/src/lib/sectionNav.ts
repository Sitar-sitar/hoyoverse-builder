export const HOME_SECTION_IDS = [
  "section-build",
  "section-targets",
  "section-constellations",
  "section-parties",
  "section-upgrades",
  "section-relics",
] as const;

export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

export type ActiveSectionParams = {
  visibleIds: readonly string[];
  sectionOrder?: readonly string[];
  scrollY: number;
  innerHeight: number;
  scrollHeight: number;
  bottomThreshold?: number;
};

/**
 * 表示中セクション集合とスクロール位置から現在のアクティブセクションを決定する。
 * ページ最下部付近に達した場合は、短い末尾セクションでも選択できるよう末尾セクションを返す。
 */
export function resolveActiveSectionId({
  visibleIds,
  sectionOrder = HOME_SECTION_IDS,
  scrollY,
  innerHeight,
  scrollHeight,
  bottomThreshold = 24,
}: ActiveSectionParams): string {
  if (sectionOrder.length === 0) return "";
  if (scrollHeight > 0 && innerHeight > 0 && scrollY + innerHeight >= scrollHeight - bottomThreshold) {
    return sectionOrder[sectionOrder.length - 1]!;
  }
  const visibleSet = new Set(visibleIds);
  for (const id of sectionOrder) {
    if (visibleSet.has(id)) return id;
  }
  return sectionOrder[0]!;
}
