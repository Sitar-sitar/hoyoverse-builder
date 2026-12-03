import { uiErrorText } from "@/content/errors";
import {uiFormat} from "@/content/ui";
import { uiText as resolveUiText } from "@/content/ui";
import { uiDictionary } from "@/content/ui";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { selectPresentation } from "@/content/presentation";
import PartyAppearances from "@/components/PartyAppearances";
import SiteHeader from "@/components/SiteHeader";
import TranslationFeedbackModal from "@/components/TranslationFeedbackModal";
import CatalogShelf, { SHELF_SECTION_IDS, shelfBatchOptions, shelfEntries, type ShelfSort, type ShelfStatusFilter } from "@/components/variants/CatalogShelf";
import PartyFormation, { type FormationOption } from "@/components/variants/PartyFormation";
import ProgressionStepper, { type ProgressionProfile } from "@/components/variants/ProgressionStepper";
import { useDisplayVariant } from "@/contexts/DisplaySettingsContext";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { applyCatalogGameSwitch, buildCatalogUrl, parseCatalogUrl, type CatalogGameId, type CatalogUrlState } from "@/lib/catalogUrl";
import { matchesSearchQuery, normalizeSearchText } from "@/lib/searchNormalize";
import { useUserRoster } from "@/lib/userRoster";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, BookOpen, Check, CheckCircle2, Copy, Loader2, Search, Star, Users } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

type GameId = CatalogGameId;
type LocalizedText = { ja: string; en: string; "zh-CN": string };

const GAMES: Record<GameId, { short: string; name: string }> = {
  hsr: { short: "HSR", name: resolveUiText("ui.pages_CharacterCatalog_literals1.literal1") },
  genshin: { short: "GI", name: resolveUiText("ui.pages_CharacterCatalog_literals1.literal2") },
  zzz: { short: "ZZZ", name: resolveUiText("ui.pages_CharacterCatalog_literals1.literal3") },
};

const uiText = uiDictionary({
  "back": "ui.pages_CharacterCatalog.dictionary1.back",
  "baseline": "ui.pages_CharacterCatalog.dictionary1.baseline",
  "batch": "ui.pages_CharacterCatalog.dictionary1.batch",
  "batchAll": "ui.pages_CharacterCatalog.dictionary1.batchAll",
  "batchFilter": "ui.pages_CharacterCatalog.dictionary1.batchFilter",
  "build": "ui.pages_CharacterCatalog.dictionary1.build",
  "catalogFailed": "ui.pages_CharacterCatalog.dictionary1.catalogFailed",
  "catalogStatus": "ui.pages_CharacterCatalog.dictionary1.catalogStatus",
  "clearFilters": "ui.pages_CharacterCatalog.dictionary1.clearFilters",
  "close": "ui.pages_CharacterCatalog.dictionary1.close",
  "context": "ui.pages_CharacterCatalog.dictionary1.context",
  "detailDescription": "ui.pages_CharacterCatalog.dictionary1.detailDescription",
  "detailEmpty": "ui.pages_CharacterCatalog.dictionary1.detailEmpty",
  "detailFailed": "ui.pages_CharacterCatalog.dictionary1.detailFailed",
  "eyebrow": "ui.pages_CharacterCatalog.dictionary1.eyebrow",
  "goal": "ui.pages_CharacterCatalog.dictionary1.goal",
  "jump": "ui.pages_CharacterCatalog.dictionary1.jump",
  "loading": "ui.pages_CharacterCatalog.dictionary1.loading",
  "mainStats": "ui.pages_CharacterCatalog.dictionary1.mainStats",
  "noFixedTarget": "ui.pages_CharacterCatalog.dictionary1.noFixedTarget",
  "noMatch": "ui.pages_CharacterCatalog.dictionary1.noMatch",
  "notFound": "ui.pages_CharacterCatalog.dictionary1.notFound",
  "parties": "ui.pages_CharacterCatalog.dictionary1.parties",
  "partyChecked": "ui.pages_CharacterCatalog.dictionary1.partyChecked",
  "partyCommunity": "ui.pages_CharacterCatalog.dictionary1.partyCommunity",
  "partyDataAsOf": "ui.pages_CharacterCatalog.dictionary1.partyDataAsOf",
  "partyMembers": "ui.pages_CharacterCatalog.dictionary1.partyMembers",
  "partyNone": "ui.pages_CharacterCatalog.dictionary1.partyNone",
  "partySelect": "ui.pages_CharacterCatalog.dictionary1.partySelect",
  "partySource": "ui.pages_CharacterCatalog.dictionary1.partySource",
  "partyTargets": "ui.pages_CharacterCatalog.dictionary1.partyTargets",
  "partyUpdated": "ui.pages_CharacterCatalog.dictionary1.partyUpdated",
  "partyVersion": "ui.pages_CharacterCatalog.dictionary1.partyVersion",
  "pending": "ui.pages_CharacterCatalog.dictionary1.pending",
  "preparing": "ui.pages_CharacterCatalog.dictionary1.preparing",
  "progression": "ui.pages_CharacterCatalog.dictionary1.progression",
  "relic": "ui.pages_CharacterCatalog.dictionary1.relic",
  "retry": "ui.pages_CharacterCatalog.dictionary1.retry",
  "reviewed": "ui.pages_CharacterCatalog.dictionary1.reviewed",
  "search": "ui.pages_CharacterCatalog.dictionary1.search",
  "secondary": "ui.pages_CharacterCatalog.dictionary1.secondary",
  "sectionProgression": "ui.pages_CharacterCatalog.dictionary1.sectionProgression",
  "sectionStats": "ui.pages_CharacterCatalog.dictionary1.sectionStats",
  "sort": "ui.pages_CharacterCatalog.dictionary1.sort",
  "sortBatch": "ui.pages_CharacterCatalog.dictionary1.sortBatch",
  "sortCatalog": "ui.pages_CharacterCatalog.dictionary1.sortCatalog",
  "source": "ui.pages_CharacterCatalog.dictionary1.source",
  "statusAll": "ui.pages_CharacterCatalog.dictionary1.statusAll",
  "statusFilter": "ui.pages_CharacterCatalog.dictionary1.statusFilter",
  "strict": "ui.pages_CharacterCatalog.dictionary1.strict",
  "subtitle": "ui.pages_CharacterCatalog.dictionary1.subtitle",
  "synergy": "ui.pages_CharacterCatalog.dictionary1.synergy",
  "targets": "ui.pages_CharacterCatalog.dictionary1.targets",
  "title": "ui.pages_CharacterCatalog.dictionary1.title",
  "uidFree": "ui.pages_CharacterCatalog.dictionary1.uidFree",
  "updated": "ui.pages_CharacterCatalog.dictionary1.updated"
});

function localText(text: LocalizedText, language: "ja" | "en" | "zh-CN") {
  return text[language];
}

export default function CharacterCatalog() {
  const { language } = useLanguage();
  const copy = uiText[language];
  const progressionVariant = useDisplayVariant("progressionStepper");
  const formationVariant = useDisplayVariant("partyFormation");
  const chromeVariant = useDisplayVariant("siteChrome");
  const isShelf = useDisplayVariant("catalogShelf") === "shelf";
  const initialState = useMemo(() => parseCatalogUrl(window.location.search), []);
  const [game, setGame] = useState<GameId>(initialState.game);
  const [selectedName, setSelectedName] = useState(initialState.character);
  const [filter, setFilter] = useState(initialState.q);
  // 案 C の図鑑だけで使う推奨PTの選択。legacy の全案一覧では使わない。
  const [selectedPartyId, setSelectedPartyId] = useState("");
  // 案 B のカード棚だけで使う絞り込み・並び順・不正な直リンクの案内・閉じたあとのフォーカス先。
  const [statusFilter, setStatusFilter] = useState<ShelfStatusFilter>(initialState.status);
  const [batchFilter, setBatchFilter] = useState<number | null>(initialState.batch);
  const [sortOrder, setSortOrder] = useState<ShelfSort>(initialState.sort);
  const [ownedOnly, setOwnedOnly] = useState<boolean>(Boolean(initialState.owned));
  const [favOnly, setFavOnly] = useState<boolean>(Boolean(initialState.fav));
  const [importDraft, setImportDraft] = useState("");
  const [importStatus, setImportStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [openerName, setOpenerName] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const qDebounceRef = useRef<number | null>(null);
  const roster = useUserRoster();
  const urlStateRef = useRef<CatalogUrlState>({
    game,
    character: selectedName,
    q: filter,
    status: statusFilter,
    batch: batchFilter,
    sort: sortOrder,
    owned: ownedOnly,
    fav: favOnly,
  });
  urlStateRef.current = {
    game,
    character: selectedName,
    q: filter,
    status: statusFilter,
    batch: batchFilter,
    sort: sortOrder,
    owned: ownedOnly,
    fav: favOnly,
  };

  function writeUrl(nextState: CatalogUrlState, mode: "push" | "replace", includeShelf = isShelf) {
    const next = buildCatalogUrl(window.location.href, nextState, { includeShelfParams: includeShelf });
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next === current) return;
    if (mode === "push") window.history.pushState(null, "", next);
    else window.history.replaceState(null, "", next);
  }

  const catalogQuery = trpc.build.referenceCatalog.useQuery(undefined, { staleTime: 10 * 60_000 });
  const catalog = useMemo(() => selectPresentation(catalogQuery.data), [catalogQuery.data]);
  const entries = catalog?.games[game] ?? [];
  const batchOptions = useMemo(() => shelfBatchOptions(entries), [entries]);
  const identityKeyByName = useMemo(
    () => new Map(entries.map((entry) => [entry.name, (entry as { identityKey?: string | null }).identityKey ?? null])),
    [entries]
  );
  const filteredEntries = useMemo(() => {
    const keyword = normalizeSearchText(filter);
    return entries.filter((entry) => {
      if (keyword && !matchesSearchQuery([entry.name], filter)) return false;
      const key = (entry as { identityKey?: string | null }).identityKey ?? null;
      if (ownedOnly && !roster.isOwned(key)) return false;
      if (favOnly && !roster.isFavorite(key)) return false;
      return true;
    });
  }, [entries, filter, ownedOnly, favOnly, roster]);
  const shelfVisibleEntries = useMemo(
    () => shelfEntries(entries, { keyword: filter, status: statusFilter, batch: batchFilter, sort: sortOrder }),
    [entries, filter, statusFilter, batchFilter, sortOrder],
  );
  const hasShelfFilters = Boolean(filter.trim()) || statusFilter !== "all" || batchFilter !== null;
  const hasLegacyFilters = Boolean(filter.trim()) || ownedOnly || favOnly;
  const gameOwnedCount = useMemo(
    () => entries.filter((entry) => roster.isOwned((entry as { identityKey?: string | null }).identityKey ?? null)).length,
    [entries, roster]
  );

  useEffect(() => {
    const onPopState = () => {
      if (qDebounceRef.current !== null) {
        window.clearTimeout(qDebounceRef.current);
        qDebounceRef.current = null;
      }
      const next = parseCatalogUrl(window.location.search);
      setGame(next.game);
      setSelectedName(next.character);
      setFilter(next.q);
      setStatusFilter(next.status);
      setBatchFilter(next.batch);
      setSortOrder(next.sort);
      setOwnedOnly(Boolean(next.owned));
      setFavOnly(Boolean(next.fav));
      setNotFound(false);
      setOpenerName("");
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (qDebounceRef.current !== null) window.clearTimeout(qDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    // カード棚は自動で選ばない。取得できた一覧に無い名前・バッチだけを不正と判断し、取得中・失敗中は断定しない。
    if (isShelf) {
      if (!catalogQuery.isSuccess) return;
      let nextCharacter = selectedName;
      let nextBatch = batchFilter;
      let changed = false;
      if (selectedName && !entries.some((entry) => entry.name === selectedName)) {
        nextCharacter = "";
        setSelectedName("");
        setNotFound(true);
        changed = true;
      }
      if (batchFilter !== null && !batchOptions.includes(batchFilter)) {
        nextBatch = null;
        setBatchFilter(null);
        changed = true;
      }
      if (changed) {
        writeUrl({ ...urlStateRef.current, character: nextCharacter, batch: nextBatch }, "replace", true);
      }
      return;
    }
    if (!entries.length) return;
    if (!entries.some((entry) => entry.name === selectedName)) {
      const fallback = entries[0]?.name ?? "";
      setSelectedName(fallback);
      writeUrl({ ...urlStateRef.current, character: fallback }, "replace", false);
    } else {
      const currentUrlGame = new URLSearchParams(window.location.search).get("game");
      if (currentUrlGame !== game) {
        writeUrl({ ...urlStateRef.current, character: selectedName }, "replace", false);
      }
    }
  }, [entries, batchOptions, selectedName, batchFilter, isShelf, catalogQuery.isSuccess, game]);

  // ゲーム・キャラクターが変わったら先頭の案へ戻す（存在しない id も部品側で先頭に戻る）。
  useEffect(() => {
    setSelectedPartyId("");
  }, [game, selectedName]);

  const referenceQuery = trpc.build.reference.useQuery(
    { game, name: selectedName || "-" },
    { enabled: Boolean(selectedName), staleTime: 10 * 60_000 },
  );
  const reference = selectPresentation(referenceQuery.data);

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.name === (reference?.name ?? selectedName)) ?? null,
    [entries, reference?.name, selectedName]
  );
  const selectedIdentityKey = (selectedEntry as { identityKey?: string | null } | null)?.identityKey ?? null;
  const selectedIsOwned = roster.isOwned(selectedIdentityKey);
  const selectedIsFavorite = roster.isFavorite(selectedIdentityKey);

  const detail = reference ? (
    <div className="space-y-8">
      <section className="paper-card border border-stone-300 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="detail-mono text-[9px] text-stone-500">{GAMES[game].short} / {reference.guide.profileId ?? resolveUiText("ui.pages_CharacterCatalog_displayflow1.display1")}</p>
            <h2 className="display-serif mt-2 text-3xl font-bold sm:text-4xl">{reference.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedIdentityKey && (
              <>
                <button
                  type="button"
                  data-testid="catalog-detail-owned-toggle"
                  aria-pressed={selectedIsOwned}
                  onClick={() => roster.toggleOwned(selectedIdentityKey)}
                  className={cn(
                    "detail-mono inline-flex min-h-9 items-center gap-1.5 border px-2.5 py-1 text-[10px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700",
                    selectedIsOwned
                      ? "border-emerald-700 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : "border-stone-400 text-stone-700 hover:border-stone-900 dark:border-stone-600 dark:text-stone-200"
                  )}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {resolveUiText(selectedIsOwned ? "ui.pages_CharacterCatalog.dictionary1.toggleOwnedRemove" : "ui.pages_CharacterCatalog.dictionary1.toggleOwnedAdd")}
                </button>
                <button
                  type="button"
                  data-testid="catalog-detail-favorite-toggle"
                  aria-pressed={selectedIsFavorite}
                  aria-label={resolveUiText(selectedIsFavorite ? "ui.pages_CharacterCatalog.dictionary1.favoriteRemove" : "ui.pages_CharacterCatalog.dictionary1.favoriteAdd")}
                  onClick={() => roster.toggleFavorite(selectedIdentityKey)}
                  className={cn(
                    "inline-flex min-h-9 min-w-9 items-center justify-center border px-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700",
                    selectedIsFavorite
                      ? "border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-950/60 dark:text-amber-200"
                      : "border-stone-400 text-stone-600 hover:border-stone-900 dark:border-stone-600 dark:text-stone-300"
                  )}
                >
                  <Star className={cn("h-4 w-4", selectedIsFavorite && "fill-current")} aria-hidden="true" />
                </button>
              </>
            )}
            <span className={cn("inline-flex items-center gap-1.5 border px-2.5 py-1 detail-mono text-[9px]", reference.status === "reviewed" ? "border-emerald-700 text-emerald-800" : "border-stone-400 text-stone-500")}>
              {reference.status === "reviewed" && <CheckCircle2 className="h-3.5 w-3.5" />}
              {reference.status === "reviewed" ? uiFormat("ui.pages_CharacterCatalog_displayflow1.display2", {v0:String(copy.reviewed),v1:String(copy.batch),v2:String(reference.batch)}) : copy.pending}
            </span>
            <TranslationFeedbackModal
              pagePath="/characters"
              initialOriginalText={reference.name}
              triggerTestId="catalog-detail-feedback-trigger"
            />
          </div>
        </div>
        <p className="mt-5 max-w-3xl font-serif text-base leading-7 text-stone-700">{reference.guide.headline}</p>
      </section>

      <section id={SHELF_SECTION_IDS[0]} className="scroll-mt-20">
        <div className="flex items-center gap-2 border-b border-stone-400 pb-3">
          <BookOpen className="h-4 w-4 text-amber-800" />
          <h3 className="display-serif text-2xl font-semibold">{copy.build}</h3>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="border border-stone-300 p-4">
            <p className="detail-mono text-[9px] text-stone-500">{copy.relic}</p>
            <p className="mt-2 text-sm font-semibold leading-6">{reference.guide.relicSet}</p>
          </div>
          <div className="border border-stone-300 p-4">
            <p className="detail-mono text-[9px] text-stone-500">{copy.secondary}</p>
            <p className="mt-2 text-sm font-semibold leading-6">{reference.guide.planarSet}</p>
          </div>
        </div>

        <div className="mt-4 border border-stone-300 p-4">
          <p className="detail-mono text-[9px] text-stone-500">{copy.mainStats}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {reference.guide.mainStats.map((stat) => (
              <div key={`${stat.slot}:${stat.value}`} className="flex items-start justify-between gap-4 border-b border-stone-200 py-2 text-sm last:border-b-0">
                <span className="text-stone-500">{stat.slot}</span>
                <span className="text-right font-semibold">{stat.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id={SHELF_SECTION_IDS[1]} className="scroll-mt-20">
        <div className="border-b border-stone-400 pb-3"><h3 className="display-serif text-2xl font-semibold">{copy.targets}</h3></div>
        {reference.guide.targets.length ? (
          <div className="mt-4 overflow-x-auto border border-stone-300">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead className="bg-stone-100 detail-mono text-[9px] text-stone-500">
                <tr><th className="px-4 py-3 text-left">{resolveUiText("ui.pages_CharacterCatalog_brand1.literal1")}</th><th className="px-4 py-3 text-right">{copy.strict}</th><th className="px-4 py-3 text-right">{copy.goal}</th><th className="px-4 py-3 text-right">{copy.baseline}</th></tr>
              </thead>
              <tbody>
                {reference.guide.targets.map((target) => (
                  <tr key={target.key} className="border-t border-stone-200">
                    <td className="px-4 py-3 font-semibold">{target.label}</td>
                    <td className="px-4 py-3 text-right font-mono">{target.targets["厳選"]}{target.unit}</td>
                    <td className="bg-amber-50/70 px-4 py-3 text-right font-mono font-bold text-amber-900">{target.targets["目標"]}{target.unit}</td>
                    <td className="px-4 py-3 text-right font-mono">{target.targets["妥協"]}{target.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-4 border border-stone-300 p-4 text-sm leading-6 text-stone-600">{copy.noFixedTarget}</p>}
        {reference.guide.targetContext && <div className="mt-4 border-l-2 border-amber-700 pl-4"><p className="detail-mono text-[9px] text-stone-500">{copy.context}</p><p className="mt-2 text-sm leading-6 text-stone-600">{reference.guide.targetContext}</p></div>}
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 detail-mono text-[9px] text-stone-500">
          {reference.guide.sourceLabel && <span>{copy.source}: {reference.guide.sourceLabel}</span>}
          {reference.guide.updatedAt && <span>{copy.updated}: {reference.guide.updatedAt}</span>}
        </div>
      </section>

      <section id={SHELF_SECTION_IDS[2]} className="scroll-mt-20">
        <div className="flex items-center gap-2 border-b border-stone-400 pb-3"><Users className="h-4 w-4 text-amber-800" /><h3 className="display-serif text-2xl font-semibold">{copy.parties}</h3></div>
        {formationVariant === "formation" ? (
          <PartyFormation
            options={reference.partyRecommendations.options as unknown as FormationOption[]}
            selectedId={selectedPartyId}
            onSelect={setSelectedPartyId}
            selectedName={reference.name}
            baseTargets={reference.guide.targets}
            language={language}
            tone="light"
            labels={{ select: copy.partySelect, members: copy.partyMembers, synergy: copy.synergy, targets: copy.partyTargets, version: copy.partyVersion, dataAsOf: copy.partyDataAsOf, updated: copy.partyUpdated, source: copy.partySource, community: copy.partyCommunity, checked: copy.partyChecked, noData: copy.partyNone }}
            ownedKeys={roster.ownedSet}
            identityKeyByName={identityKeyByName}
          />
        ) : (
        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          {reference.partyRecommendations.options.map((option) => (
            <article key={option.id} className="border border-stone-300 p-4">
              <p className="detail-mono text-[9px] text-amber-800">{resolveUiText("ui.pages_CharacterCatalog_brand1.literal2")}{option.rank}</p>
              <h4 className="mt-2 font-serif text-lg font-semibold">{localText(option.title as LocalizedText, language)}</h4>
              <div className="mt-4 space-y-2">
                {option.members.map((member, index) => (
                  <div key={`${option.id}:${index}`} className="flex items-center justify-between gap-3 border-b border-stone-200 pb-2 text-xs last:border-b-0">
                    <span className="font-semibold">{localText(member.name as LocalizedText, language)}</span>
                    <span className="text-stone-500">{localText(member.role as LocalizedText, language)}</span>
                  </div>
                ))}
              </div>
              {option.synergy[0] && <div className="mt-4"><p className="detail-mono text-[8px] text-stone-500">{copy.synergy}</p><p className="mt-1 text-xs leading-5 text-stone-600">{localText(option.synergy[0] as LocalizedText, language)}</p></div>}
            </article>
          ))}
        </div>
        )}
        <PartyAppearances appearances={reference.partyAppearances} language={language} />
      </section>

      <section id={SHELF_SECTION_IDS[3]} className="scroll-mt-20">
        <div className="border-b border-stone-400 pb-3"><h3 className="display-serif text-2xl font-semibold">{copy.progression}</h3></div>
        {progressionVariant === "stepper" ? (
          <ProgressionStepper game={game} tone="light" mode="catalog" profile={reference.constellations as unknown as ProgressionProfile} resetKey={`${game}:${reference.name}`} emptyText={copy.preparing} />
        ) : reference.constellations.dataStatus === "curated" && reference.constellations.effects.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {reference.constellations.effects.map((effect) => (
              <article key={effect.level} className="border border-stone-300 p-4">
                <div className="flex items-center justify-between gap-3"><span className="detail-mono text-[9px] text-amber-800">{localText(reference.constellations.rankLabel as LocalizedText, language)} {effect.level}</span></div>
                <h4 className="mt-2 text-sm font-bold">{localText(effect.name as LocalizedText, language)}</h4>
                <p className="mt-2 text-xs leading-5 text-stone-600">{localText(effect.description as LocalizedText, language)}</p>
              </article>
            ))}
          </div>
        ) : <p className="mt-4 border border-stone-300 p-4 text-sm leading-6 text-stone-600">{copy.preparing}</p>}
      </section>
    </div>
  ) : null;

  const changeGame = (next: GameId) => {
    if (next === game) return;
    if (qDebounceRef.current !== null) {
      window.clearTimeout(qDebounceRef.current);
      qDebounceRef.current = null;
    }
    const nextState = applyCatalogGameSwitch(urlStateRef.current, next);
    setGame(nextState.game);
    setSelectedName("");
    setFilter("");
    setStatusFilter("all");
    setBatchFilter(null);
    setNotFound(false);
    setOpenerName("");
    writeUrl(nextState, "push");
  };

  const handleFilterChange = (nextFilter: string) => {
    setFilter(nextFilter);
    if (qDebounceRef.current !== null) {
      window.clearTimeout(qDebounceRef.current);
    }
    qDebounceRef.current = window.setTimeout(() => {
      qDebounceRef.current = null;
      writeUrl({ ...urlStateRef.current, q: nextFilter }, "replace");
    }, 300);
  };

  const handleStatusChange = (nextStatus: ShelfStatusFilter) => {
    setStatusFilter(nextStatus);
    writeUrl({ ...urlStateRef.current, status: nextStatus }, "replace", true);
  };

  const handleBatchChange = (nextBatch: number | null) => {
    setBatchFilter(nextBatch);
    writeUrl({ ...urlStateRef.current, batch: nextBatch }, "replace", true);
  };

  const handleSortChange = (nextSort: ShelfSort) => {
    setSortOrder(nextSort);
    writeUrl({ ...urlStateRef.current, sort: nextSort }, "replace", true);
  };

  const toggleOwnedFilter = () => {
    const next = !ownedOnly;
    setOwnedOnly(next);
    writeUrl({ ...urlStateRef.current, owned: next }, "replace", isShelf);
  };

  const toggleFavFilter = () => {
    const next = !favOnly;
    setFavOnly(next);
    writeUrl({ ...urlStateRef.current, fav: next }, "replace", isShelf);
  };

  const handleCopyRosterBackup = async () => {
    const json = roster.exportJson();
    try {
      await navigator.clipboard?.writeText(json);
    } catch {
      // Fallback: fill import box for manual copy if clipboard unavailable
      setImportDraft(json);
    }
    toast.success(resolveUiText("ui.pages_CharacterCatalog.dictionary1.copiedToast"));
  };

  const handleApplyRosterImport = () => {
    const result = roster.importJson(importDraft);
    if (!result.ok) {
      setImportStatus({ tone: "error", text: resolveUiText("ui.pages_CharacterCatalog.dictionary1.importError") });
      return;
    }
    const text = uiFormat(
      "ui.pages_CharacterCatalog.dictionary1.importSuccess",
      { owned: result.ownedCount, favorites: result.favoriteCount },
      language
    );
    setImportStatus({ tone: "ok", text });
    toast.success(text);
  };

  const clearAllFilters = () => {
    if (qDebounceRef.current !== null) {
      window.clearTimeout(qDebounceRef.current);
      qDebounceRef.current = null;
    }
    setFilter("");
    setOwnedOnly(false);
    setFavOnly(false);
    if (isShelf) {
      setStatusFilter("all");
      setBatchFilter(null);
      writeUrl({ ...urlStateRef.current, q: "", status: "all", batch: null, owned: false, fav: false }, "replace", true);
    } else {
      writeUrl({ ...urlStateRef.current, q: "", owned: false, fav: false }, "replace", false);
    }
  };

  const openShelfCard = (name: string) => {
    setOpenerName(name);
    setNotFound(false);
    setSelectedName(name);
    writeUrl({ ...urlStateRef.current, character: name }, "push", true);
  };

  const closeShelfCard = () => {
    setSelectedName("");
    writeUrl({ ...urlStateRef.current, character: "" }, "push", true);
  };

  const selectLegacyCharacter = (name: string) => {
    if (name === selectedName) return;
    setSelectedName(name);
    writeUrl({ ...urlStateRef.current, character: name }, "push", false);
  };

  const shelfShowingText = uiFormat("ui.pages_CharacterCatalog.dictionary1.showingCount", { shown: shelfVisibleEntries.length, total: entries.length }, language);
  const legacyShowingText = uiFormat("ui.pages_CharacterCatalog.dictionary1.showingCount", { shown: filteredEntries.length, total: entries.length }, language);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900" data-site-chrome={chromeVariant === "unified" ? "unified" : undefined} data-game={chromeVariant === "unified" ? game : undefined}>
      {chromeVariant === "unified" ? <SiteHeader activePage="catalog" game={game}><span className="detail-mono hidden text-[11px] text-stone-500 sm:inline">{copy.uidFree} / {copy.catalogStatus.replace("{count}", catalogQuery.data ? String(catalogQuery.data.total) : "…")}</span><LanguageSwitcher /></SiteHeader> : (
      <header className="container pt-6 sm:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-stone-400 py-3">
          <Link href="/" className="detail-mono inline-flex items-center gap-2 text-[9px] text-amber-800 underline-offset-4 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />{copy.back}
          </Link>
          <div className="flex items-center gap-3">
            <span className="detail-mono text-[9px] text-stone-500">{copy.uidFree} / {copy.catalogStatus.replace("{count}", catalogQuery.data ? String(catalogQuery.data.total) : "…")}</span>
            <LanguageSwitcher />
          </div>
        </div>
      </header>
      )}

      <main className="container pb-20 pt-10 sm:pt-14">
        <section className="border-b border-stone-300 pb-8">
          <p className="detail-mono text-[10px] text-amber-800">{copy.eyebrow}</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="display-serif text-4xl font-bold tracking-[-.04em] sm:text-6xl">{copy.title}</h1>
              <p className="mt-4 max-w-2xl font-serif text-sm leading-7 text-stone-600 sm:text-base">{copy.subtitle}</p>
            </div>
            {catalogQuery.data && (
              <p className="detail-mono text-[9px] text-stone-500">{resolveUiText("ui.pages_CharacterCatalog_brand1.literal3")}{catalogQuery.data.reviewed} / {catalogQuery.data.total}
              </p>
            )}
          </div>
        </section>

        {isShelf ? (
          <CatalogShelf
            game={game}
            games={GAMES}
            onGameChange={changeGame}
            totalInGame={entries.length}
            entries={shelfVisibleEntries}
            batchOptions={batchOptions}
            keyword={filter}
            onKeywordChange={handleFilterChange}
            status={statusFilter}
            onStatusChange={handleStatusChange}
            batch={batchFilter}
            onBatchChange={handleBatchChange}
            sort={sortOrder}
            onSortChange={handleSortChange}
            hasActiveFilters={hasShelfFilters}
            onClearFilters={clearAllFilters}
            catalogState={catalogQuery.isError ? "error" : catalogQuery.isSuccess ? "ready" : "loading"}
            onCatalogRetry={() => void catalogQuery.refetch()}
            notFound={notFound}
            selectedName={selectedName}
            onSelect={openShelfCard}
            onClose={closeShelfCard}
            detailState={referenceQuery.error ? "error" : reference ? "ready" : referenceQuery.isFetching || referenceQuery.isLoading ? "loading" : "empty"}
            onDetailRetry={() => void referenceQuery.refetch()}
            searchRef={searchRef}
            openerName={openerName}
            labels={{ search: copy.search, noMatch: copy.noMatch, reviewed: copy.reviewed, pending: copy.pending, batch: copy.batch, statusFilter: copy.statusFilter, statusAll: copy.statusAll, batchFilter: copy.batchFilter, batchAll: copy.batchAll, sort: copy.sort, sortCatalog: copy.sortCatalog, sortBatch: copy.sortBatch, catalogFailed: copy.catalogFailed, retry: copy.retry, loading: copy.loading, notFound: copy.notFound, close: copy.close, jump: copy.jump, sections: [copy.build, copy.sectionStats, copy.parties, copy.sectionProgression], detailFailed: copy.detailFailed, detailEmpty: copy.detailEmpty, detailDescription: copy.detailDescription, showingCount: shelfShowingText, clearFilters: copy.clearFilters }}
          >
            {detail}
          </CatalogShelf>
        ) : (
        <section className="mt-8 grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside>
            <div className="grid grid-cols-3 gap-1 border border-stone-300 bg-stone-100/70 p-1">
              {(Object.keys(GAMES) as GameId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => changeGame(id)}
                  className={cn("min-h-11 px-2 text-[10px] font-semibold transition-colors", game === id ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200")}
                  aria-pressed={game === id}
                >
                  {GAMES[id].short}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="detail-mono text-[10px] text-stone-500">{GAMES[game].name} / {legacyShowingText}</p>
              <button
                type="button"
                onClick={clearAllFilters}
                disabled={!hasLegacyFilters}
                className="detail-mono min-h-9 border border-stone-300 px-2 text-[10px] text-stone-700 transition-colors hover:border-stone-900 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copy.clearFilters}
              </button>
            </div>

            <div className="relative mt-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                value={filter}
                onChange={(event) => handleFilterChange(event.target.value)}
                placeholder={copy.search}
                className="h-11 rounded-none border-stone-400 bg-transparent pl-9 shadow-none focus-visible:ring-amber-700"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="detail-mono text-[10px] text-stone-600" data-testid="catalog-owned-count">
                {uiFormat("ui.pages_CharacterCatalog.dictionary1.ownedCount", { owned: gameOwnedCount, total: entries.length }, language)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="catalog-filter-owned"
                  aria-pressed={ownedOnly}
                  onClick={toggleOwnedFilter}
                  className={cn(
                    "detail-mono min-h-9 border px-2 text-[10px] transition-colors",
                    ownedOnly ? "border-stone-900 bg-stone-900 text-stone-50" : "border-stone-300 text-stone-700 hover:border-stone-700"
                  )}
                >
                  {resolveUiText("ui.pages_CharacterCatalog.dictionary1.ownedFilter")}
                </button>
                <button
                  type="button"
                  data-testid="catalog-filter-fav"
                  aria-pressed={favOnly}
                  onClick={toggleFavFilter}
                  className={cn(
                    "detail-mono min-h-9 border px-2 text-[10px] transition-colors",
                    favOnly ? "border-amber-700 bg-amber-800 text-stone-50" : "border-stone-300 text-stone-700 hover:border-stone-700"
                  )}
                >
                  {resolveUiText("ui.pages_CharacterCatalog.dictionary1.favoriteFilter")}
                </button>
              </div>
            </div>

            <div className="mt-3 max-h-[560px] overflow-y-auto border-y border-stone-300">
              {catalogQuery.isLoading && <div className="flex items-center gap-2 px-3 py-5 text-xs text-stone-500"><Loader2 className="h-4 w-4 animate-spin" />{resolveUiText("ui.pages_CharacterCatalog_brand1.literal4")}</div>}
              {!catalogQuery.isLoading && filteredEntries.length === 0 && (
                <div className="px-3 py-5">
                  <p className="text-xs text-stone-500">{copy.noMatch}</p>
                  {hasLegacyFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="mt-3 inline-flex min-h-9 items-center border border-stone-900 bg-stone-900 px-3 text-xs font-semibold text-stone-50 hover:bg-amber-900"
                    >
                      {copy.clearFilters}
                    </button>
                  )}
                </div>
              )}
              {filteredEntries.map((entry) => {
                const key = (entry as { identityKey?: string | null }).identityKey ?? null;
                const isSelected = selectedName === entry.name;
                const entryOwned = roster.isOwned(key);
                const entryFav = roster.isFavorite(key);
                return (
                  <div
                    key={`${entry.game}:${entry.name}`}
                    className={cn(
                      "flex items-center border-b border-stone-200 transition-colors last:border-b-0",
                      isSelected ? "bg-stone-900 text-white" : "hover:bg-stone-100"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selectLegacyCharacter(entry.name)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-3 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{entry.name}</span>
                        {entryOwned && (
                          <span
                            className={cn(
                              "detail-mono shrink-0 border px-1 py-0.5 text-[9px]",
                              isSelected ? "border-emerald-300/60 text-emerald-200" : "border-emerald-700/40 text-emerald-800"
                            )}
                          >
                            {resolveUiText("ui.pages_CharacterCatalog.dictionary1.ownedBadge")}
                          </span>
                        )}
                      </span>
                      <span className={cn("detail-mono shrink-0 text-[8px]", isSelected ? "text-stone-300" : entry.status === "reviewed" ? "text-emerald-800" : "text-stone-400")}>
                        {entry.status === "reviewed" ? uiFormat("ui.pages_CharacterCatalog_displayflow1.display3", {v0:String(entry.batch)}) : resolveUiText("ui.pages_CharacterCatalog_displayflow1.display4")}
                      </span>
                    </button>
                    {key && (
                      <button
                        type="button"
                        data-testid={`catalog-fav-${entry.name}`}
                        aria-pressed={entryFav}
                        aria-label={`${entry.name} ${resolveUiText(entryFav ? "ui.pages_CharacterCatalog.dictionary1.favoriteRemove" : "ui.pages_CharacterCatalog.dictionary1.favoriteAdd")}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          roster.toggleFavorite(key);
                        }}
                        className={cn(
                          "inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center pr-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700",
                          entryFav
                            ? isSelected ? "text-amber-300" : "text-amber-600"
                            : isSelected ? "text-stone-300 hover:text-white" : "text-stone-400 hover:text-stone-700"
                        )}
                      >
                        <Star className={cn("h-4 w-4", entryFav && "fill-current")} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <details className="mt-4 border border-stone-300 bg-stone-50/70 p-3 text-xs" data-testid="catalog-roster-backup">
              <summary className="detail-mono cursor-pointer text-[10px] font-semibold text-stone-700">
                {resolveUiText("ui.pages_CharacterCatalog.dictionary1.backupTitle")}
              </summary>
              <div className="mt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyRosterBackup()}
                  className="detail-mono inline-flex min-h-9 w-full items-center justify-center gap-1.5 border border-stone-400 bg-white px-2.5 py-1.5 text-[10px] text-stone-800 hover:border-stone-900"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {resolveUiText("ui.pages_CharacterCatalog.dictionary1.exportCopy")}
                </button>
                <div className="space-y-1.5">
                  <textarea
                    value={importDraft}
                    onChange={(event) => {
                      setImportDraft(event.target.value);
                      if (importStatus) setImportStatus(null);
                    }}
                    rows={3}
                    aria-label={resolveUiText("ui.pages_CharacterCatalog.dictionary1.importLabel")}
                    className="w-full border border-stone-400 bg-white p-2 font-mono text-[11px] text-stone-900 focus-visible:outline-2 focus-visible:outline-amber-700"
                  />
                  <button
                    type="button"
                    onClick={handleApplyRosterImport}
                    className="detail-mono inline-flex min-h-9 w-full items-center justify-center border border-stone-900 bg-stone-900 px-2.5 py-1.5 text-[10px] text-stone-50 hover:bg-amber-900"
                  >
                    {resolveUiText("ui.pages_CharacterCatalog.dictionary1.importApply")}
                  </button>
                  {importStatus && (
                    <p
                      data-testid="catalog-roster-import-status"
                      className={cn("text-[11px]", importStatus.tone === "error" ? "text-rose-700" : "text-emerald-800")}
                    >
                      {importStatus.text}
                    </p>
                  )}
                </div>
              </div>
            </details>
          </aside>

          <div className="min-w-0">
            {referenceQuery.isFetching && !reference && (
              <div className="flex min-h-72 items-center justify-center border-y border-stone-300">
                <Loader2 className="mr-3 h-5 w-5 animate-spin text-amber-800" />
                <span className="detail-mono text-[10px] text-stone-500">{resolveUiText("ui.pages_CharacterCatalog_brand1.literal5")}</span>
              </div>
            )}

            {referenceQuery.error && (
              <div className="border border-rose-300 bg-rose-50 p-5 text-sm text-rose-800">{uiErrorText(referenceQuery.error)}</div>
            )}

            {detail}
          </div>
        </section>
        )}
      </main>
      <footer className="container flex flex-wrap items-center justify-end gap-3 border-t border-stone-300 py-5">
        <TranslationFeedbackModal pagePath="/characters" triggerTestId="catalog-footer-feedback-trigger" />
      </footer>
    </div>
  );
}
