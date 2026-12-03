import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { GAUGE_TIERS } from "@/components/variants/StatGauge";
import { selectPresentation } from "@/content/presentation";
import { uiText } from "@/content/ui";
import type { CatalogGameId } from "@/lib/catalogUrl";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { useUserRoster } from "@/lib/userRoster";
import { Check, ExternalLink, Loader2, Star } from "lucide-react";
import React, { useEffect, useState } from "react";
import { Link } from "wouter";

export type CharacterQuickPreviewSheetProps = {
  open: boolean;
  game: CatalogGameId;
  memberName: string;
  roleLabel?: string;
  identityKey?: string | null;
  onClose: () => void;
};

function useIsMobileViewport(): boolean {
  const [mobile, setMobile] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(max-width: 767px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  return mobile;
}

export default function CharacterQuickPreviewSheet({
  open,
  game,
  memberName,
  roleLabel,
  identityKey,
  onClose,
}: CharacterQuickPreviewSheetProps) {
  const isMobile = useIsMobileViewport();
  const roster = useUserRoster();

  const referenceQuery = trpc.build.reference.useQuery(
    { game, name: memberName },
    { enabled: open && Boolean(memberName), staleTime: 10 * 60_000 }
  );
  const reference = selectPresentation(referenceQuery.data);
  const isOwned = roster.isOwned(identityKey);
  const isFavorite = roster.isFavorite(identityKey);
  const goalTierKey = GAUGE_TIERS[1]!;

  const catalogHref = `/characters?${new URLSearchParams({ game, character: memberName }).toString()}`;

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        data-testid="character-quick-preview-sheet"
        className={cn(
          "flex flex-col gap-0 p-0",
          isMobile ? "max-h-[85vh] rounded-t-xl" : "w-full sm:max-w-md"
        )}
      >
        <SheetHeader className="border-b border-stone-300 px-5 pb-4 pt-5 dark:border-stone-700">
          {roleLabel && (
            <div className="mb-1">
              <span
                data-testid="quick-preview-role-badge"
                className="detail-mono inline-block border border-amber-700/50 bg-amber-50 px-2 py-0.5 text-[10px] text-amber-900 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-200"
              >
                {roleLabel}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pr-7">
            <SheetTitle className="display-serif text-2xl font-bold">
              {reference?.name ?? memberName}
            </SheetTitle>
            {identityKey && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="quick-preview-owned-toggle"
                  aria-pressed={isOwned}
                  onClick={() => roster.toggleOwned(identityKey)}
                  className={cn(
                    "detail-mono inline-flex min-h-9 items-center gap-1 border px-2 py-1 text-[10px] transition-colors",
                    isOwned
                      ? "border-emerald-700 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : "border-stone-400 text-stone-700 hover:border-stone-900 dark:border-stone-600 dark:text-stone-200"
                  )}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {uiText(
                    isOwned
                      ? "ui.pages_CharacterCatalog.dictionary1.toggleOwnedRemove"
                      : "ui.pages_CharacterCatalog.dictionary1.toggleOwnedAdd"
                  )}
                </button>
                <button
                  type="button"
                  data-testid="quick-preview-favorite-toggle"
                  aria-pressed={isFavorite}
                  aria-label={uiText(
                    isFavorite
                      ? "ui.pages_CharacterCatalog.dictionary1.favoriteRemove"
                      : "ui.pages_CharacterCatalog.dictionary1.favoriteAdd"
                  )}
                  onClick={() => roster.toggleFavorite(identityKey)}
                  className={cn(
                    "inline-flex min-h-9 min-w-9 items-center justify-center border px-2 transition-colors",
                    isFavorite
                      ? "border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-950/60 dark:text-amber-200"
                      : "border-stone-400 text-stone-600 hover:border-stone-900 dark:border-stone-600 dark:text-stone-300"
                  )}
                >
                  <Star className={cn("h-4 w-4", isFavorite && "fill-current")} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <SheetDescription className="sr-only">
            {uiText("ui.pages_Home.quickPreview.description")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {referenceQuery.isFetching && !reference ? (
            <div className="flex items-center gap-2 py-8 text-sm text-stone-600 dark:text-stone-300">
              <Loader2 className="h-4 w-4 animate-spin text-amber-700" aria-hidden="true" />
              {uiText("ui.pages_Home.quickPreview.loading")}
            </div>
          ) : referenceQuery.error ? (
            <p className="border-l-2 border-rose-700 pl-3 text-sm text-rose-800 dark:text-rose-200">
              {uiText("ui.pages_Home.quickPreview.error")}
            </p>
          ) : reference ? (
            <>
              <p className="font-serif text-sm leading-6 text-stone-700 dark:text-stone-200">
                {reference.guide.headline}
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-stone-300 p-3 dark:border-stone-700">
                  <p className="detail-mono text-[10px] text-stone-500 dark:text-stone-400">
                    {uiText("ui.pages_Home.quickPreview.relicPrimary")}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {reference.guide.relicSet}
                  </p>
                </div>
                <div className="border border-stone-300 p-3 dark:border-stone-700">
                  <p className="detail-mono text-[10px] text-stone-500 dark:text-stone-400">
                    {uiText("ui.pages_Home.quickPreview.relicSecondary")}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {reference.guide.planarSet}
                  </p>
                </div>
              </div>

              {reference.guide.mainStats.length > 0 && (
                <section>
                  <p className="detail-mono text-[10px] text-stone-500 dark:text-stone-400">
                    {uiText("ui.pages_Home.quickPreview.mainStats")}
                  </p>
                  <div className="mt-2 divide-y divide-stone-200 border border-stone-300 dark:divide-stone-700 dark:border-stone-700">
                    {reference.guide.mainStats.map((stat) => (
                      <div
                        key={`${stat.slot}:${stat.value}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <span className="text-stone-600 dark:text-stone-300">{stat.slot}</span>
                        <span className="font-semibold text-stone-900 dark:text-stone-100">{stat.value}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {reference.guide.targets.length > 0 && (
                <section>
                  <p className="detail-mono text-[10px] text-stone-500 dark:text-stone-400">
                    {uiText("ui.pages_Home.quickPreview.targets")}
                  </p>
                  <div className="mt-2 divide-y divide-stone-200 border border-stone-300 dark:divide-stone-700 dark:border-stone-700">
                    {reference.guide.targets.map((target) => {
                      const goalValue = target.targets[goalTierKey];
                      return (
                        <div
                          key={target.key}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <span className="text-stone-700 dark:text-stone-200">
                            {target.label}
                          </span>
                          <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                            {goalValue !== undefined ? `${goalValue}${target.unit}` : "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          ) : null}
        </div>

        <SheetFooter className="flex-row items-center justify-between gap-2 border-t border-stone-300 px-5 py-3 dark:border-stone-700">
          <Link
            href={catalogHref}
            data-testid="quick-preview-open-catalog"
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 border border-stone-900 bg-stone-900 px-3 text-xs font-semibold text-stone-50 transition-colors hover:bg-amber-900 dark:border-amber-200 dark:bg-amber-200 dark:text-stone-950"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            {uiText("ui.pages_Home.quickPreview.openCatalog")}
          </Link>
          <button
            type="button"
            data-testid="quick-preview-close-button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center border border-stone-400 px-4 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-900 dark:border-stone-600 dark:text-stone-100"
          >
            {uiText("ui.pages_Home.quickPreview.close")}
          </button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
