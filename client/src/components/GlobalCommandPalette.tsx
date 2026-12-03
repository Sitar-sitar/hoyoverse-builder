import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { uiText } from "@/content/ui";
import { useComposition } from "@/hooks/useComposition";
import type { CatalogGameId } from "@/lib/catalogUrl";
import { dispatchCommandUidSelection, OPEN_COMMAND_PALETTE_EVENT } from "@/lib/commandPaletteEvents";
import { matchesSearchQuery } from "@/lib/searchNormalize";
import { trpc } from "@/lib/trpc";
import { loadUidHistory, type UidHistoryEntry } from "@/lib/uidHistory";
import { BookOpen, History, Sparkles } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";

const GAMES: readonly CatalogGameId[] = ["hsr", "genshin", "zzz"];
const MAX_UID_ITEMS = 6;
const MAX_CHARACTER_ITEMS = 18;
const MAX_TERM_ITEMS = 18;

type RecentUidCandidate = {
  game: CatalogGameId;
  entry: UidHistoryEntry;
};

const GAME_BADGE_STYLES: Record<CatalogGameId, string> = {
  hsr: "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200",
  genshin: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200",
  zzz: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
};

export default function GlobalCommandPalette() {
  const [location, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recentUids, setRecentUids] = useState<RecentUidCandidate[]>([]);

  const {
    onCompositionStart,
    onCompositionEnd,
    onKeyDown: handleCompositionKeyDown,
    isComposing,
  } = useComposition<HTMLInputElement>();

  const searchIndexQuery = trpc.build.searchIndex.useQuery(undefined, {
    enabled: open,
    staleTime: 10 * 60_000,
  });

  const refreshRecentUids = useCallback(() => {
    const combined: RecentUidCandidate[] = [];
    for (const game of GAMES) {
      for (const entry of loadUidHistory(game)) {
        combined.push({ game, entry });
      }
    }
    combined.sort((left, right) => right.entry.updatedAt - left.entry.updatedAt);
    setRecentUids(combined);
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (nextOpen) {
        refreshRecentUids();
      } else {
        setQuery("");
      }
    },
    [refreshRecentUids]
  );

  useEffect(() => {
    if (open) {
      refreshRecentUids();
    }
  }, [open, refreshRecentUids]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        const target = event.target as HTMLElement | null;
        if (target?.isContentEditable) return;
        event.preventDefault();
        setOpen((previous) => {
          const next = !previous;
          if (next) refreshRecentUids();
          else setQuery("");
          return next;
        });
      }
    };
    const handleCustomOpen = () => {
      handleOpenChange(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, handleCustomOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, handleCustomOpen);
    };
  }, [handleOpenChange, refreshRecentUids]);

  const gameLabel = useCallback((game: CatalogGameId) => {
    if (game === "hsr") return uiText("ui.components_SiteHeader_glossary1.commandPalette.gameHsr");
    if (game === "genshin") return uiText("ui.components_SiteHeader_glossary1.commandPalette.gameGenshin");
    return uiText("ui.components_SiteHeader_glossary1.commandPalette.gameZzz");
  }, []);

  const filteredUids = useMemo(
    () =>
      recentUids
        .filter(({ entry }) => matchesSearchQuery([entry.uid, entry.label ?? ""], query))
        .slice(0, MAX_UID_ITEMS),
    [query, recentUids]
  );

  const filteredCharacters = useMemo(() => {
    const characters = searchIndexQuery.data?.characters ?? [];
    return characters
      .filter((character) => matchesSearchQuery([character.name], query))
      .slice(0, MAX_CHARACTER_ITEMS);
  }, [query, searchIndexQuery.data?.characters]);

  const filteredTerms = useMemo(() => {
    const terms = searchIndexQuery.data?.terms ?? [];
    return terms
      .filter((term) => matchesSearchQuery([term.name, term.reading, ...term.aliases], query))
      .slice(0, MAX_TERM_ITEMS);
  }, [query, searchIndexQuery.data?.terms]);

  const selectRecentUid = useCallback(
    (candidate: RecentUidCandidate) => {
      if (isComposing()) return;
      handleOpenChange(false);
      dispatchCommandUidSelection({ game: candidate.game, uid: candidate.entry.uid });
      if (location !== "/") {
        setLocation(`/?game=${candidate.game}`);
      }
    },
    [handleOpenChange, isComposing, location, setLocation]
  );

  const selectCharacter = useCallback(
    (game: CatalogGameId, name: string) => {
      if (isComposing()) return;
      handleOpenChange(false);
      setLocation(`/characters?${new URLSearchParams({ game, character: name }).toString()}`);
    },
    [handleOpenChange, isComposing, setLocation]
  );

  const selectTerm = useCallback(
    (game: CatalogGameId, id: string) => {
      if (isComposing()) return;
      handleOpenChange(false);
      setLocation(`/glossary?${new URLSearchParams({ game, term: id }).toString()}`);
    },
    [handleOpenChange, isComposing, setLocation]
  );

  const hasResults = filteredUids.length > 0 || filteredCharacters.length > 0 || filteredTerms.length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="overflow-hidden p-0 sm:max-w-xl"
        showCloseButton={false}
        data-testid="global-command-palette"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{uiText("ui.components_SiteHeader_glossary1.commandPalette.title")}</DialogTitle>
          <DialogDescription>
            {uiText("ui.components_SiteHeader_glossary1.commandPalette.description")}
          </DialogDescription>
        </DialogHeader>
        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={uiText("ui.components_SiteHeader_glossary1.commandPalette.placeholder")}
            onCompositionStart={onCompositionStart}
            onCompositionEnd={onCompositionEnd}
            onKeyDown={(event) => {
              handleCompositionKeyDown(event);
              const nativeComposing =
                Boolean((event.nativeEvent as KeyboardEvent | undefined)?.isComposing) || event.keyCode === 229;
              if (event.key === "Enter" && (isComposing() || nativeComposing)) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
          />
          <CommandList className="max-h-[min(65vh,420px)]">
            {searchIndexQuery.isLoading && !hasResults ? (
              <div className="px-4 py-6 text-center text-sm text-stone-600 dark:text-stone-300">
                {uiText("ui.components_SiteHeader_glossary1.commandPalette.loading")}
              </div>
            ) : null}

            {searchIndexQuery.isError && !hasResults ? (
              <div className="px-4 py-6 text-center text-sm text-rose-700 dark:text-rose-300">
                {uiText("ui.components_SiteHeader_glossary1.commandPalette.loadFailed")}
              </div>
            ) : null}

            {!searchIndexQuery.isLoading && !searchIndexQuery.isError && !hasResults ? (
              <CommandEmpty>
                {uiText("ui.components_SiteHeader_glossary1.commandPalette.empty")}
              </CommandEmpty>
            ) : null}

            {filteredUids.length > 0 ? (
              <CommandGroup heading={uiText("ui.components_SiteHeader_glossary1.commandPalette.groupRecentUids")}>
                {filteredUids.map((candidate) => (
                  <CommandItem
                    key={`uid:${candidate.game}:${candidate.entry.uid}`}
                    value={`uid:${candidate.game}:${candidate.entry.uid}`}
                    onSelect={() => selectRecentUid(candidate)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <History className="size-4 shrink-0 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                      <span className="font-mono text-sm tabular-nums text-stone-900 dark:text-stone-100">
                        {candidate.entry.uid}
                      </span>
                      {candidate.entry.label ? (
                        <span className="truncate text-xs text-stone-600 dark:text-stone-300">
                          {candidate.entry.label}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${GAME_BADGE_STYLES[candidate.game]}`}
                    >
                      {gameLabel(candidate.game)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            {filteredCharacters.length > 0 ? (
              <CommandGroup heading={uiText("ui.components_SiteHeader_glossary1.commandPalette.groupCharacters")}>
                {filteredCharacters.map((character) => (
                  <CommandItem
                    key={`char:${character.game}:${character.name}`}
                    value={`char:${character.game}:${character.name}`}
                    onSelect={() => selectCharacter(character.game, character.name)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Sparkles className="size-4 shrink-0 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                      <span className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                        {character.name}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${GAME_BADGE_STYLES[character.game]}`}
                    >
                      {gameLabel(character.game)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            {filteredTerms.length > 0 ? (
              <CommandGroup heading={uiText("ui.components_SiteHeader_glossary1.commandPalette.groupTerms")}>
                {filteredTerms.map((term) => (
                  <CommandItem
                    key={`term:${term.game}:${term.id}`}
                    value={`term:${term.game}:${term.id}`}
                    onSelect={() => selectTerm(term.game, term.id)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <BookOpen className="size-4 shrink-0 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                      <span className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                        {term.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-stone-500 dark:text-stone-400">
                        {term.category}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${GAME_BADGE_STYLES[term.game]}`}
                    >
                      {gameLabel(term.game)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
