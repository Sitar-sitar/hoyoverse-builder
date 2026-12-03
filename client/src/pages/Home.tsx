import { uiErrorText } from "@/content/errors";
import { uiFormat, uiText } from "@/content/ui";
import { uiDictionary } from "@/content/ui";
import { Button } from "@/components/ui/button";
import { selectPresentation } from "@/content/presentation";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import { classifyLookupError } from "@/lib/errorRecovery";
import {
  isValidUidForGame,
  loadLastUid,
  loadUidHistory,
  removeUidHistoryEntry,
  restoreUidHistoryEntry,
  saveLastUid,
  updateUidLabel,
  type UidHistoryEntry,
} from "@/lib/uidHistory";
import { HOME_SECTION_IDS, resolveActiveSectionId, type HomeSectionId } from "@/lib/sectionNav";
import { localText, partyAdjustedComparisons, recommendationsFromComparisons, type Comparison, type LocalizedText, type PartyTargetChange, type PriorityRecommendation, type TierName } from "@/lib/buildComparisons";
import CharacterQuickPreviewSheet from "@/components/CharacterQuickPreviewSheet";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { ProfileSetupGuide } from "@/components/ProfileSetupGuide";
import SiteHeader from "@/components/SiteHeader";
import TranslationFeedbackModal from "@/components/TranslationFeedbackModal";
import PartyFormation, { type FormationBaseTarget, type FormationLabels, type FormationOption, type PartyMemberPreviewSelection } from "@/components/variants/PartyFormation";
import ProgressionStepper from "@/components/variants/ProgressionStepper";
import TopPortal from "@/components/variants/TopPortal";
import { StatGauge, UpgradePriorities } from "@/components/variants/StatGauge";
import { useDisplayVariant } from "@/contexts/DisplaySettingsContext";
import { useLanguage, type AppLanguage } from "@/contexts/LanguageContext";
import { consumePendingCommandUidSelection, SELECT_UID_COMMAND_EVENT, type CommandUidSelection } from "@/lib/commandPaletteEvents";
import { closePreviewHistory, pushPreviewHistory, readPreviewParam, stripPreviewParamFromUrl } from "@/lib/previewUrl";
import { isValidRosterIdentityKey, useUserRoster } from "@/lib/userRoster";
import { ArrowDownRight, Check, CircleAlert, Clock3, Copy, Database, Loader2, RotateCw, Search, ShieldCheck, Sparkles, X } from "lucide-react";
import React, { FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

type GameId = "hsr" | "genshin" | "zzz";
type EquipmentAction = { recommendationKey: string; statLabel: string; action: "主ステータスを変更" | "サブステータスを厳選"; slot: string; slotScope?: "specific" | "any"; equippedName: string | null; currentMain: string | null; desiredStat: string; reason: string };
type PartyCommunitySource = { label: LocalizedText; url: string; checkedAt: string; note: LocalizedText; status: "crossChecked" | "watching" };
type PartyRecommendation = { id: string; rank: 1 | 2 | 3; title: LocalizedText; members: Array<{ name: LocalizedText; role: LocalizedText }>; synergy: LocalizedText[]; targetChanges: PartyTargetChange[]; targetSummary: LocalizedText; gameVersion: string; dataAsOf: string; updatedAt: string; sourceLabel: LocalizedText; sourceUrl: string; communitySources: PartyCommunitySource[] };
type PartyRecommendationSet = { gameVersion: string; dataAsOf: string; updatedAt: string; options: PartyRecommendation[] };
type ConstellationEffect = { level: number; name: LocalizedText; description: LocalizedText; targetChanges?: PartyTargetChange[]; caution?: LocalizedText };
type ConstellationProfile = { rankLabel: LocalizedText; acquiredRank: number; dataStatus: "curated" | "preparing"; gameVersion: string; dataAsOf: string; updatedAt: string; sourceLabel: LocalizedText; sourceUrl: string; effects: ConstellationEffect[]; activeTargetChanges: PartyTargetChange[] };
type Character = {
  id: string; name: string; level: number | null; rank: number | null; portrait: string | null; element: string; elementColor: string | null; path: string;
  identity?: { game: GameId; sourceId: string; key: string; displayName: string; variantOf: string | null; resolved: boolean; resolution: "provider" | "curated-id-map" | "unresolved" };
  lightCone: { name: string; level: number | null; rank: number | null; icon: string | null } | null;
  relics: Array<{ id: string; name: string; slot?: string; setName: string; level: number | null; icon: string | null; main: { name: string; display: string } | null; subs: Array<{ name: string; display: string }> }>;
  allStats: Array<{ name: string; display: string; icon: string | null }>;
  statsNote?: string;
  statsStatus?: "final" | "unavailable";
  dataSource?: "MiHoMo" | "Enka";
  guide: { headline: string; relicSet: string; planarSet: string; mainStats: Array<{ slot: string; value: string }>; targetContext?: string; dataAsOf?: string; updatedAt?: string; sourceLabel?: string };
  comparisons: Comparison[];
  recommendations: PriorityRecommendation[];
  equipmentActions: EquipmentAction[];
  partyRecommendations?: PartyRecommendationSet;
  constellations?: ConstellationProfile;
};

const TIERS: TierName[] = ["厳選", "目標", "妥協"];
const GAMES: Record<GameId, { short: string; name: string; eyebrow: string; description: string; equipment: string; setPrimary: string; setSecondary: string; uidHint: string; characterRank: string; weaponRank: string }> = {
  hsr: { short: "HSR", name: uiText("ui.pages_Home_literals1.literal1"), eyebrow: uiText("ui.pages_Home_literals1.literal2"), description: uiText("ui.pages_Home_literals1.literal3"), equipment: uiText("ui.pages_Home_literals1.literal4"), setPrimary: uiText("ui.pages_Home_literals1.literal5"), setSecondary: uiText("ui.pages_Home_literals1.literal6"), uidHint: uiText("ui.pages_Home_literals1.literal7"), characterRank: "E", weaponRank: "S" },
  genshin: { short: "GI", name: uiText("ui.pages_Home_literals1.literal8"), eyebrow: uiText("ui.pages_Home_literals1.literal9"), description: uiText("ui.pages_Home_literals1.literal10"), equipment: uiText("ui.pages_Home_literals1.literal11"), setPrimary: uiText("ui.pages_Home_literals1.literal12"), setSecondary: uiText("ui.pages_Home_literals1.literal13"), uidHint: uiText("ui.pages_Home_literals1.literal14"), characterRank: uiText("ui.pages_Home_literals1.literal15"), weaponRank: uiText("ui.pages_Home_literals1.literal16") },
  zzz: { short: "ZZZ", name: uiText("ui.pages_Home_literals1.literal17"), eyebrow: uiText("ui.pages_Home_literals1.literal18"), description: uiText("ui.pages_Home_literals1.literal19"), equipment: uiText("ui.pages_Home_literals1.literal20"), setPrimary: uiText("ui.pages_Home_literals1.literal21"), setSecondary: uiText("ui.pages_Home_literals1.literal22"), uidHint: uiText("ui.pages_Home_literals1.literal23"), characterRank: uiText("ui.pages_Home_literals1.literal24"), weaponRank: uiText("ui.pages_Home_literals1.literal25") },
};

function formatTime(iso?: string) {
  return iso ? new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "—";
}

async function loadSampleBuild(targetGame: GameId) {
  if (targetGame === "hsr") return (await import("@/content/sampleBuilds/hsr")).sampleHsrBuild;
  if (targetGame === "genshin") return (await import("@/content/sampleBuilds/genshin")).sampleGenshinBuild;
  return (await import("@/content/sampleBuilds/zzz")).sampleZzzBuild;
}

type SampleLookupPayload = Awaited<ReturnType<typeof loadSampleBuild>>;

function TierMark({ passed }: { passed: boolean | null }) {
  if (passed === null) return <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-stone-300 text-[10px] text-stone-400">—</span>;
  return passed ? <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-800 text-white"><Check className="h-3 w-3" /></span> : <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-rose-300 text-rose-700"><X className="h-3 w-3" /></span>;
}

function RelicCard({ relic }: { relic: Character["relics"][number] }) {
  const { language } = useLanguage();
  const substatsLabel = uiDictionary({ relicSubstats: "ui.pages_Home.topSummary.relicSubstats" })[language].relicSubstats;
  const subs = relic.subs.slice(0, 4);
  return <article className="border-t border-stone-300 pt-4">
    <div className="flex gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center bg-stone-200/70">{relic.icon ? <img src={relic.icon} alt="" className="h-11 w-11 object-contain" /> : <Sparkles className="h-4 w-4 text-stone-500" />}</div><div className="min-w-0 flex-1"><p className="detail-mono text-[9px] text-stone-500">+{relic.level ?? "—"} / {relic.setName || uiText("ui.pages_Home_displayflow1.display1")}</p><h4 className="mt-1 truncate text-sm font-bold">{relic.name}</h4>{relic.main && <p className="mt-1 text-xs text-stone-600">{uiText("ui.pages_Home_literals1.literal26")}<span className="font-semibold text-stone-900">{relic.main.name} {relic.main.display}</span></p>}</div></div>
    {subs.length > 0 && (
      <details className="mt-2 pl-[60px]" data-testid="relic-substats-details">
        <summary className="cursor-pointer text-[11px] font-medium text-stone-600">
          {substatsLabel} ({subs.length})
        </summary>
        <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-stone-600">
          {subs.map((sub, index) => <p key={`${sub.name}-${index}`} className="flex justify-between gap-2"><span>{sub.name}</span><span className="font-medium text-stone-950">{sub.display}</span></p>)}
        </div>
      </details>
    )}
  </article>;
}


type PreviewTarget = {
  name: string;
  roleLabel?: string;
  identityKey?: string | null;
};

function HomePartyFormation({
  game,
  options,
  selectedId,
  onSelect,
  selectedName,
  baseTargets,
  language,
  labels,
  ownedKeys,
  onSelectMember,
}: {
  game: GameId;
  options: FormationOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  selectedName: string;
  baseTargets: FormationBaseTarget[];
  language: AppLanguage;
  labels: FormationLabels;
  ownedKeys: ReadonlySet<string>;
  onSelectMember: (member: PartyMemberPreviewSelection & { identityKey: string | null }) => void;
}) {
  const catalogQuery = trpc.build.referenceCatalog.useQuery(undefined, { staleTime: 10 * 60_000 });
  const catalogEntries = useMemo(
    () => selectPresentation(catalogQuery.data)?.games[game] ?? [],
    [catalogQuery.data, game]
  );
  const identityKeyByName = useMemo(
    () => new Map(catalogEntries.map((entry) => [entry.name, (entry as { identityKey?: string | null }).identityKey ?? null])),
    [catalogEntries]
  );
  const resolvableNames = useMemo(
    () => new Set(catalogEntries.map((entry) => entry.name)),
    [catalogEntries]
  );

  return (
    <PartyFormation
      options={options}
      selectedId={selectedId}
      onSelect={onSelect}
      selectedName={selectedName}
      baseTargets={baseTargets}
      language={language}
      tone="dark"
      labels={labels}
      ownedKeys={ownedKeys}
      identityKeyByName={identityKeyByName}
      resolvableNames={resolvableNames}
      onSelectMember={(member) =>
        onSelectMember({
          ...member,
          identityKey: identityKeyByName.get(member.name) ?? null,
        })
      }
    />
  );
}

export default function Home() {
  const { t, language } = useLanguage();
  const roster = useUserRoster();
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const progressionVariant = useDisplayVariant("progressionStepper");
  const gaugeVariant = useDisplayVariant("statGauge");
  const formationVariant = useDisplayVariant("partyFormation");
  const portalVariant = useDisplayVariant("topPortal");
  const chromeVariant = useDisplayVariant("siteChrome");
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const requestedGame = initialParams.get("game");
  // `in` は constructor 等の継承した名前も通すため、GAMES 自身のキーだけを受け付ける。
  const initialGame = (requestedGame && Object.hasOwn(GAMES, requestedGame) ? requestedGame : "hsr") as GameId;
  const requestedUid = (initialParams.get("uid") ?? "").replace(/\D/g, "");
  const requestedCharacterId = initialParams.get("character") ?? "";
  const initialUid = isValidUidForGame(initialGame, requestedUid) ? requestedUid : loadLastUid(initialGame);
  const [game, setGame] = useState<GameId>(initialGame);
  const [uid, setUid] = useState(initialUid);
  // A remembered UID is only prefilled. Never start a remote lookup until the user submits the form.
  const [lookupUid, setLookupUid] = useState("");
  const [selectedId, setSelectedId] = useState(requestedCharacterId);
  const [selectedPartyId, setSelectedPartyId] = useState("");
  const [historyEntries, setHistoryEntries] = useState<UidHistoryEntry[]>(() => loadUidHistory?.(initialGame) ?? []);
  const [sampleData, setSampleData] = useState<SampleLookupPayload | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [focusUidSignal, setFocusUidSignal] = useState(0);
  const toastedLookupRef = useRef("");
  const activeGame = GAMES[game];
  const gameDescription = t(game === "hsr" ? "hsrDescription" : game === "genshin" ? "genshinDescription" : "zzzDescription");
  const equipmentLabel = t(game === "hsr" ? "lightCone" : game === "genshin" ? "weapon" : "wEngine");
  const primarySetLabel = t(game === "hsr" ? "relics" : game === "genshin" ? "artifacts" : "driveDiscs");
  const validUid = isValidUidForGame(game, uid);
  const query = trpc.build.lookup.useQuery({ game, uid: lookupUid || "0" }, { enabled: Boolean(lookupUid), retry: false, staleTime: 60_000 });
  const activeBuildData = sampleData ?? query.data;
  const characters = useMemo(() => (activeBuildData?.characters ?? []).map(character => selectPresentation(character)!) as Character[], [activeBuildData?.characters]);
  const selected = useMemo(() => characters.find((character) => character.id === selectedId) ?? characters[0], [characters, selectedId]);
  const selectedParty = selected?.partyRecommendations?.options.find((option) => option.id === selectedPartyId) ?? selected?.partyRecommendations?.options[0];
  const combinedTargetChanges = useMemo(() => [...(selectedParty?.targetChanges ?? []), ...(selected?.constellations?.activeTargetChanges ?? [])], [selected?.constellations?.activeTargetChanges, selectedParty?.targetChanges]);
  const activeComparisons = useMemo(() => partyAdjustedComparisons(selected?.comparisons ?? [], selected?.allStats ?? [], combinedTargetChanges, language), [combinedTargetChanges, language, selected?.allStats, selected?.comparisons]);
  const activeRecommendations = useMemo(() => recommendationsFromComparisons(activeComparisons, language), [activeComparisons, language]);
  // HSR は取得元（MiHoMo / Enka）で算出の説明が違うため、サーバーの日本語注記ではなく言語別の文言を出す。
  const statsNote = game === "hsr"
    ? (selected?.dataSource ?? activeBuildData?.dataSource) === "Enka"
      ? t(selected?.statsStatus === "unavailable" ? "enkaStatsUnavailable" : "enkaFinalStatsNote")
      : t(selected?.statsStatus === "unavailable" ? "mihomoStatsUnavailable" : "mihomoFinalStatsNote")
    : selected?.statsNote;

  useEffect(() => { if (characters.length && !characters.some((character) => character.id === selectedId)) setSelectedId(characters[0]?.id ?? ""); }, [characters, selectedId]);
  useEffect(() => { setSelectedPartyId(selected?.partyRecommendations?.options[0]?.id ?? ""); }, [selected?.id]);
  useEffect(() => {
    if (characters.length === 0 && !sampleData) {
      if (readPreviewParam(window.location.search)) {
        stripPreviewParamFromUrl();
      }
      setPreviewTarget(null);
    }
  }, [characters.length, sampleData]);
  useEffect(() => {
    const handlePopState = () => {
      const nextPreview = readPreviewParam(window.location.search);
      if (!nextPreview) {
        setPreviewTarget(null);
      } else if (characters.length > 0 || sampleData) {
        setPreviewTarget((previous) => (previous?.name === nextPreview ? previous : { name: nextPreview }));
      } else {
        stripPreviewParamFromUrl();
        setPreviewTarget(null);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [characters.length, sampleData]);
  function openMemberPreview(member: PartyMemberPreviewSelection & { identityKey: string | null }) {
    pushPreviewHistory(member.name);
    setPreviewTarget({ name: member.name, roleLabel: member.roleLabel, identityKey: member.identityKey });
  }
  function closeMemberPreview() {
    setPreviewTarget(null);
    closePreviewHistory();
  }
  function startLookup(targetUid: string) {
    const normalized = targetUid.trim();
    if (!isValidUidForGame(game, normalized)) return;
    toastedLookupRef.current = "";
    setPreviewTarget(null);
    stripPreviewParamFromUrl();
    setSampleData(null);
    saveLastUid(game, normalized);
    setHistoryEntries(loadUidHistory?.(game) ?? []);
    setUid(normalized);
    setLookupUid(normalized);
  }
  function runExplicitLookupForGame(targetGame: GameId, targetUid: string) {
    const normalized = targetUid.trim();
    if (!isValidUidForGame(targetGame, normalized)) return;
    toastedLookupRef.current = "";
    setPreviewTarget(null);
    stripPreviewParamFromUrl();
    setSampleData(null);
    setGame(targetGame);
    setSelectedId("");
    saveLastUid(targetGame, normalized);
    setHistoryEntries(loadUidHistory?.(targetGame) ?? []);
    setUid(normalized);
    setLookupUid(normalized);
  }
  useEffect(() => {
    const pending = consumePendingCommandUidSelection();
    if (pending) {
      runExplicitLookupForGame(pending.game, pending.uid);
    }
    const handleCommandUid = (event: Event) => {
      const detail = (event as CustomEvent<CommandUidSelection>).detail;
      if (!detail) return;
      consumePendingCommandUidSelection();
      runExplicitLookupForGame(detail.game, detail.uid);
    };
    window.addEventListener(SELECT_UID_COMMAND_EVENT, handleCommandUid);
    return () => window.removeEventListener(SELECT_UID_COMMAND_EVENT, handleCommandUid);
  }, []);
  function handleSubmit(event: FormEvent) { event.preventDefault(); startLookup(uid); }
  function selectGame(nextGame: GameId) {
    setPreviewTarget(null);
    stripPreviewParamFromUrl();
    setSampleData(null);
    setGame(nextGame);
    setUid(loadLastUid(nextGame));
    setHistoryEntries(loadUidHistory?.(nextGame) ?? []);
    setLookupUid("");
    setSelectedId("");
  }
  async function handleTrySample() {
    if (loadingSample) return;
    setLoadingSample(true);
    try {
      const loaded = await loadSampleBuild(game);
      setLookupUid("");
      setSelectedId("");
      setSampleData(loaded);
    } finally {
      setLoadingSample(false);
    }
  }
  const tierLabel = (tier: TierName) => tier === "厳選" ? t("recommended") : tier === "目標" ? t("target") : t("acceptable");
  const priorityLabel = (priority: PriorityRecommendation["priority"]) => priority === "最優先" ? t("highest") : priority === "優先" ? t("priority") : t("secondary");
  const actionLabel = (action: EquipmentAction["action"]) => action === "主ステータスを変更" ? t("changeMainStat") : t("rollSubstats");
  // 部位を特定しない提案は、部位ラベルも説明も言語別に出す（日本語の「全部位」を他言語の画面へ出さない）。
  const actionSlotLabel = (action: EquipmentAction) => action.slotScope === "any" ? t("anySlot") : action.slot;
  const actionReason = (action: EquipmentAction) => {
    if (action.slotScope === "any") return t("anySlotSubstatReason").replace("{stat}", action.desiredStat);
    if (language === "ja") return action.reason;
    if (language === "zh-CN") return action.action === "主ステータスを変更"
      ? `${action.slot}当前为${action.currentMain ?? "其他属性"}。更换为${action.desiredStat}主属性的装备，更容易补足缺口。`
      : `${action.slot}的主属性为${action.currentMain ?? action.desiredStat}。优先筛选带有${action.desiredStat}副属性的装备。`;
    return action.action === "主ステータスを変更"
      ? `${action.slot} is currently ${action.currentMain ?? "a different stat"}. Replacing it with a ${action.desiredStat} main-stat piece is the most direct way to close this gap.`
      : `${action.slot} already has ${action.currentMain ?? action.desiredStat} as its main stat. Prioritize pieces with ${action.desiredStat} substats.`;
  };
  // 案 A の強化提案用。現行カードと同じ文言を返す（表示の分岐だけで、算出は変えない）。
  const recommendationRationale = (item: PriorityRecommendation) => language === "ja" ? item.rationale : `${t("target")} ${item.target}${item.unit} / -${item.deficit.toFixed(item.unit === "%" ? 1 : 0)}${item.unit}`;
  const partyUi = uiDictionary({
  "battleNote": "ui.pages_Home.dictionary1.battleNote",
  "checked": "ui.pages_Home.dictionary1.checked",
  "community": "ui.pages_Home.dictionary1.community",
  "dataAsOf": "ui.pages_Home.dictionary1.dataAsOf",
  "eyebrow": "ui.pages_Home.dictionary1.eyebrow",
  "members": "ui.pages_Home.dictionary1.members",
  "noData": "ui.pages_Home.dictionary1.noData",
  "select": "ui.pages_Home.dictionary1.select",
  "source": "ui.pages_Home.dictionary1.source",
  "synergy": "ui.pages_Home.dictionary1.synergy",
  "targets": "ui.pages_Home.dictionary1.targets",
  "title": "ui.pages_Home.dictionary1.title",
  "updated": "ui.pages_Home.dictionary1.updated",
  "version": "ui.pages_Home.dictionary1.version"
})[language];
  const constellationUi = uiDictionary({
  "asOf": "ui.pages_Home.dictionary2.asOf",
  "battleNote": "ui.pages_Home.dictionary2.battleNote",
  "eyebrow": "ui.pages_Home.dictionary2.eyebrow",
  "locked": "ui.pages_Home.dictionary2.locked",
  "noData": "ui.pages_Home.dictionary2.noData",
  "source": "ui.pages_Home.dictionary2.source",
  "target": "ui.pages_Home.dictionary2.target",
  "title": "ui.pages_Home.dictionary2.title",
  "unlocked": "ui.pages_Home.dictionary2.unlocked",
  "updated": "ui.pages_Home.dictionary2.updated",
  "version": "ui.pages_Home.dictionary2.version"
})[language];
  const errorCopy = uiDictionary({
  "offlineNotice": "ui.pages_Home.errorRecovery.offlineNotice",
  "rateLimitWaitNote": "ui.pages_Home.errorRecovery.rateLimitWaitNote",
  "retryLookup": "ui.pages_Home.errorRecovery.retryLookup",
  "trySampleButton": "ui.pages_Home.errorRecovery.trySampleButton",
  "upstreamWaitNote": "ui.pages_Home.errorRecovery.upstreamWaitNote"
})[language];
  const sampleCopy = uiDictionary({
  "bannerBadge": "ui.pages_Home.sampleBuild.bannerBadge",
  "bannerText": "ui.pages_Home.sampleBuild.bannerText",
  "bannerPrivacyNote": "ui.pages_Home.sampleBuild.bannerPrivacyNote",
  "focusUidButton": "ui.pages_Home.sampleBuild.focusUidButton",
  "exitSampleButton": "ui.pages_Home.sampleBuild.exitSampleButton",
  "loadingSample": "ui.pages_Home.sampleBuild.loadingSample"
})[language];
  const errorWaitNoteId = useId();
  const errorPlan = useMemo(
    () => (query.error ? classifyLookupError(query.error, typeof navigator === "undefined" ? true : navigator.onLine) : null),
    [query.error],
  );
  const [retryWaiting, setRetryWaiting] = useState(false);
  useEffect(() => {
    if (!query.error || !errorPlan || errorPlan.retryDelaySeconds <= 0) {
      setRetryWaiting(false);
      return;
    }
    setRetryWaiting(true);
    const timer = window.setTimeout(() => setRetryWaiting(false), errorPlan.retryDelaySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [query.error, errorPlan]);

  const historyCopy = uiDictionary({
    copyUid: "ui.pages_Home.uidHistory.copyUid",
    uidCopied: "ui.pages_Home.uidHistory.uidCopied",
    copyFailed: "ui.pages_Home.uidHistory.copyFailed",
    undo: "ui.pages_Home.uidHistory.undo",
  })[language];

  useEffect(() => {
    if (!lookupUid || query.isFetching || !query.data || characters.length === 0 || sampleData) return;
    const key = `${game}:${query.data.player.uid}:${query.data.fetchedAt}`;
    if (toastedLookupRef.current === key) return;
    toastedLookupRef.current = key;
    toast.success(uiFormat("ui.pages_Home.uidHistory.lookupComplete", { count: characters.length }, language));
  }, [lookupUid, query.isFetching, query.data, characters.length, game, language, sampleData]);

  function handleCopyUid(targetUid: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      toast.error(historyCopy.copyFailed);
      return;
    }
    void navigator.clipboard.writeText(targetUid).then(
      () => toast.success(historyCopy.uidCopied),
      () => toast.error(historyCopy.copyFailed),
    );
  }

  function handleUpdateUidLabel(targetUid: string, label: string) {
    setHistoryEntries(updateUidLabel(game, targetUid, label));
  }

  function handleRemoveHistoryUid(targetUid: string) {
    const { entries, removed, previousIndex } = removeUidHistoryEntry(game, targetUid);
    setHistoryEntries(entries);
    if (removed) {
      toast(uiFormat("ui.pages_Home.uidHistory.removedToast", { uid: removed.uid }, language), {
        action: {
          label: historyCopy.undo,
          onClick: () => {
            setHistoryEntries(restoreUidHistoryEntry(game, removed, previousIndex));
          },
        },
      });
    }
  }

  const navCopy = uiDictionary({
    navAriaLabel: "ui.pages_Home.sectionNav.navAriaLabel",
    build: "ui.pages_Home.sectionNav.build",
    targets: "ui.pages_Home.sectionNav.targets",
    constellations: "ui.pages_Home.sectionNav.constellations",
    parties: "ui.pages_Home.sectionNav.parties",
    upgrades: "ui.pages_Home.sectionNav.upgrades",
    relics: "ui.pages_Home.sectionNav.relics",
  })[language];
  const summaryCopy = uiDictionary({
    eyebrow: "ui.pages_Home.topSummary.eyebrow",
    title: "ui.pages_Home.topSummary.title",
    jumpHint: "ui.pages_Home.topSummary.jumpHint",
  })[language];

  const [activeSection, setActiveSection] = useState<HomeSectionId>("section-build");
  const [highlightedUpgradeKey, setHighlightedUpgradeKey] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setHighlightedUpgradeKey(null);
  }, [selected?.id]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (chromeVariant !== "unified" || !selected) return;
    const visibleIds = new Set<string>();
    const updateActive = () => {
      const next = resolveActiveSectionId({
        visibleIds: Array.from(visibleIds),
        sectionOrder: HOME_SECTION_IDS,
        scrollY: window.scrollY,
        innerHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
      }) as HomeSectionId;
      setActiveSection(next);
    };

    const observer = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) visibleIds.add(entry.target.id);
              else visibleIds.delete(entry.target.id);
            }
            updateActive();
          },
          { rootMargin: "-15% 0px -65% 0px" },
        )
      : null;

    if (observer) {
      for (const id of HOME_SECTION_IDS) {
        const element = document.getElementById(id);
        if (element) observer.observe(element);
      }
    }

    window.addEventListener("scroll", updateActive, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", updateActive);
    };
  }, [chromeVariant, selected?.id]);

  function jumpToSection(sectionId: HomeSectionId) {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    el?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  function jumpToUpgradeCard(key: string) {
    setHighlightedUpgradeKey(key);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedUpgradeKey(null);
      highlightTimerRef.current = null;
    }, 1500);
    document.getElementById(`upgrade-card-${key}`)?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }

  return <div className="min-h-screen overflow-x-clip" data-site-chrome={chromeVariant === "unified" ? "unified" : undefined} data-game={chromeVariant === "unified" ? game : undefined}>
    {chromeVariant === "unified" ? <SiteHeader activePage="lookup" game={game}><LanguageSwitcher /></SiteHeader> : <header className="container pt-6 sm:pt-8"><div className="flex flex-wrap items-center justify-between gap-3 border-y border-stone-400 py-3"><div className="flex items-center gap-3"><span className="inline-block h-2 w-2 rounded-full bg-amber-700" /><p className="detail-mono text-[9px] text-stone-600">{t("publicBuildIntelligence")}</p></div><div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4"><LanguageSwitcher /><Link href="/updates" className="detail-mono text-[9px] text-amber-800 underline-offset-4 hover:underline">{t("updates")}</Link><Link href="/feedback?source=/" className="detail-mono text-[9px] text-amber-800 underline-offset-4 hover:underline">{t("translationFeedback")}</Link><Link href="/admin/feedback" className="detail-mono inline-flex h-7 items-center border border-stone-400 px-2 text-[9px] text-stone-700 transition-colors hover:border-stone-900 hover:bg-stone-900 hover:text-stone-50">{t("adminAccess")}</Link><p className="hidden detail-mono text-[9px] text-stone-500 sm:block">01 — {activeGame.short} / {t("uidOnly")}</p></div></div></header>}
    <main className="container pb-20 pt-10 sm:pt-16">
      {portalVariant === "portal" ? <TopPortal game={game} uid={uid} validUid={validUid} uidHint={activeGame.uidHint} isFetching={query.isFetching} hasResults={characters.length > 0} onUidChange={setUid} onSubmit={handleSubmit} onSelectGame={selectGame} showGuide={!lookupUid && !query.isFetching && !sampleData} historyEntries={historyEntries} onSelectHistoryUid={startLookup} onCopyUid={sampleData ? undefined : handleCopyUid} onUpdateUidLabel={handleUpdateUidLabel} onRemoveHistoryUid={handleRemoveHistoryUid} onTrySample={() => void handleTrySample()} isLoadingSample={loadingSample} focusUidSignal={focusUidSignal} /> : <section className="grid gap-10 lg:grid-cols-[1.12fr_.88fr] lg:items-end"><div><p className="detail-mono mb-4 text-[10px] text-amber-800">{activeGame.eyebrow}</p><h1 className="display-serif max-w-3xl text-5xl font-bold leading-[.98] tracking-[-.055em] text-stone-900 sm:text-7xl">{uiText("ui.pages_Home_brand1.literal1")}<br /><em className="font-medium">{uiText("ui.pages_Home_brand1.literal2")}</em></h1><p className="mt-6 max-w-xl font-serif text-base leading-7 text-stone-600">{gameDescription}</p></div>
        <form onSubmit={handleSubmit} className="paper-card border border-stone-300 p-5 sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="detail-mono text-[9px] text-stone-500">{t("archiveAccess")}</p><h2 className="display-serif mt-1 text-2xl font-semibold">{t("lookupUid")}</h2></div><Database className="h-5 w-5 text-amber-800" /></div><div className="mt-5 grid grid-cols-3 gap-1 border border-stone-300 bg-stone-100/60 p-1" role="group" aria-label={t("lookup")}>{(Object.keys(GAMES) as GameId[]).map((id) => <button key={id} type="button" onClick={() => selectGame(id)} className={cn("min-h-11 px-2 text-center text-[10px] font-semibold transition-colors", game === id ? "bg-stone-900 text-stone-50" : "text-stone-600 hover:bg-stone-200")} aria-pressed={game === id}>{GAMES[id].short}</button>)}</div><p className="detail-mono mt-2 text-[9px] text-stone-500">{activeGame.name}</p><div className="mt-4 flex gap-2"><Input value={uid} onChange={(event) => setUid(event.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={10} placeholder={activeGame.uidHint} aria-label={uiFormat("ui.pages_Home_displayflow1.display2", {v0:String(activeGame.name)})} className="h-12 rounded-none border-stone-400 bg-transparent font-mono text-sm shadow-none focus-visible:ring-amber-700" /><Button type="submit" disabled={!validUid || query.isFetching} className="h-12 rounded-none bg-stone-900 px-4 text-stone-50 hover:bg-amber-900"><Search className="h-4 w-4" /><span className="sr-only">{t("retrieve")}</span></Button></div><div className="mt-3 flex items-center gap-2 text-[11px] text-stone-500"><ShieldCheck className="h-3.5 w-3.5 text-emerald-800" />{t("publicOnly")}</div><p className="mt-2 text-[10px] leading-4 text-stone-500">{t("uidSaved")}</p><p className="mt-1 text-[10px] leading-4 text-stone-500">{t("thirdParty")}</p></form>
      </section>}
      {query.isFetching && <section className="mt-10 flex min-h-56 items-center justify-center border-y border-stone-300"><Loader2 className="mr-3 h-5 w-5 animate-spin text-amber-800" /><p className="detail-mono text-[10px] text-stone-500">{t("retrieving")}</p></section>}
      {query.error && errorPlan && (
        <section className="mt-10 border border-rose-300 bg-rose-50/50 p-5" data-testid="lookup-error-panel">
          <div className="flex gap-3">
            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            <div className="min-w-0 flex-1">
              <p className="detail-mono text-[10px] text-rose-700">{uiText("ui.pages_Home_brand1.literal3")}</p>
              <p className="mt-1 text-sm text-stone-700">{errorPlan.kind === "offline" ? errorCopy.offlineNotice : uiErrorText(query.error)}</p>
              {errorPlan.showSetupGuide && <ProfileSetupGuide game={game} includeSyncWait />}
              {errorPlan.kind === "rateLimited" && (
                <p id={errorWaitNoteId} className="mt-2 text-xs leading-5 text-stone-700">{errorCopy.rateLimitWaitNote}</p>
              )}
              {errorPlan.kind === "upstreamUnavailable" && (
                <p id={errorWaitNoteId} className="mt-2 text-xs leading-5 text-stone-700">{errorCopy.upstreamWaitNote}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-disabled={retryWaiting || query.isFetching}
                  aria-describedby={errorPlan.retryDelaySeconds > 0 ? errorWaitNoteId : undefined}
                  onClick={() => {
                    if (retryWaiting || query.isFetching) return;
                    toastedLookupRef.current = "";
                    void query.refetch?.();
                  }}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 border border-stone-900 bg-stone-900 px-3 text-xs font-semibold text-stone-50 transition-colors hover:bg-amber-900",
                    (retryWaiting || query.isFetching) && "cursor-not-allowed opacity-50 hover:bg-stone-900",
                  )}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {errorCopy.retryLookup}
                </button>
                {portalVariant === "portal" && errorPlan.kind === "upstreamUnavailable" && (
                  <button
                    type="button"
                    disabled={loadingSample}
                    onClick={() => void handleTrySample()}
                    data-testid="error-try-sample"
                    className="inline-flex min-h-10 items-center gap-1.5 border border-stone-400 bg-stone-50 px-3 text-xs font-semibold text-stone-900 transition-colors hover:border-stone-900 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-800" />
                    {loadingSample ? sampleCopy.loadingSample : errorCopy.trySampleButton}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
      {portalVariant !== "portal" && !lookupUid && !query.isFetching && !sampleData && <section className="mt-16 grid gap-8 border-t border-stone-400 pt-6 lg:grid-cols-[.7fr_1.3fr]"><p className="detail-mono text-[10px] text-stone-500">{t("howItWorks")}</p><div className="grid gap-6 sm:grid-cols-3">{[["01", t("profileSetup"), t("profileSetupBody")], ["02", t("inputUid"), t("inputUidBody")], ["03", t("nextStep"), t("nextStepBody")]].map(([number, title, body]) => <article key={number} className="border-t border-stone-300 pt-3"><p className="detail-mono text-[9px] text-amber-800">{number}</p><h3 className="mt-3 font-serif text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-stone-600">{body}</p></article>)}</div></section>}
      {portalVariant === "portal" && sampleData && (
        <section className="mt-8 border border-amber-700/60 bg-amber-50/70 p-4 sm:p-5" data-testid="sample-build-banner">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="detail-mono text-[10px] font-semibold text-amber-900">{sampleCopy.bannerBadge}</p>
              <p className="mt-1 text-sm text-stone-800">{sampleCopy.bannerText}</p>
              <p className="mt-1 text-xs text-stone-600">{sampleCopy.bannerPrivacyNote}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSampleData(null);
                  setFocusUidSignal((n) => n + 1);
                }}
                data-testid="sample-focus-uid"
                className="inline-flex min-h-9 items-center border border-stone-900 bg-stone-900 px-3 text-xs font-semibold text-stone-50 hover:bg-amber-900"
              >
                {sampleCopy.focusUidButton}
              </button>
              <button
                type="button"
                onClick={() => setSampleData(null)}
                data-testid="sample-exit"
                className="inline-flex min-h-9 items-center border border-stone-400 px-3 text-xs font-semibold text-stone-800 hover:border-stone-900"
              >
                {sampleCopy.exitSampleButton}
              </button>
            </div>
          </div>
        </section>
      )}
      {characters.length > 0 && <><section className="mt-12 border-y border-stone-400 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><p className="detail-mono text-[9px] text-stone-500">{t("archive")} / {activeBuildData?.player.name}</p><span className="h-1 w-1 rounded-full bg-stone-400" /><p className="detail-mono text-[9px] text-stone-500">{uiText("ui.pages_Home_brand1.literal4")}{activeBuildData?.player.uid}</p>{!sampleData && activeBuildData?.player.uid && <button type="button" onClick={() => handleCopyUid(activeBuildData.player.uid)} aria-label={historyCopy.copyUid} data-testid="archive-copy-uid" className="inline-flex h-6 w-6 items-center justify-center border border-stone-300 text-stone-600 hover:border-stone-900 hover:text-stone-900"><Copy className="h-3 w-3" /></button>}{game === "hsr" && activeBuildData?.dataSource === "Enka" && <><span className="h-1 w-1 rounded-full bg-amber-700" /><p className="detail-mono text-[9px] text-amber-800">{uiText("ui.pages_Home_brand1.literal5")}</p></>}</div><div className="flex items-center gap-2 text-[10px] text-stone-500"><Clock3 className="h-3.5 w-3.5" />{activeBuildData?.cached ? t("cached") : t("updated")} {formatTime(activeBuildData?.fetchedAt)}</div></div></section>
        <section className="mt-7"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="detail-mono text-[9px] text-stone-500">{t("characterSelector")}</p><h2 className="display-serif mt-1 text-3xl font-semibold">{t("publicCharacters")}</h2></div><div className="flex flex-col items-end gap-1"><p className="detail-mono text-[9px] text-stone-500">{characters.length.toString().padStart(2, "0")} {t("records")}</p>{!sampleData && (() => { const keys = characters.map((c) => `${game}:${c.id}`).filter(isValidRosterIdentityKey); if (!keys.length) return null; return (<div className="flex flex-col items-end gap-0.5"><button type="button" data-testid="add-displayed-to-owned" onClick={() => { const added = roster.addOwnedBulk(keys); if (added > 0) toast.success(uiFormat("ui.pages_Home.roster.addedDisplayedToast", { added }, language)); else toast.info(uiText("ui.pages_Home.roster.alreadyAllOwnedToast")); }} className="detail-mono inline-flex min-h-9 items-center border border-stone-400 bg-stone-50 px-2.5 py-1 text-[10px] text-stone-800 transition-colors hover:border-stone-900 hover:bg-stone-100">{uiFormat("ui.pages_Home.roster.addDisplayedToOwned", { count: keys.length }, language)}</button><p className="text-[10px] text-stone-500">{uiText("ui.pages_Home.roster.showcaseCaveat")}</p></div>); })()}</div></div><div className="flex gap-3 overflow-x-auto pb-2">{characters.map((character, index) => <button type="button" key={character.id} onClick={() => setSelectedId(character.id)} className={cn("group relative min-w-36 overflow-hidden border p-3 text-left transition-all duration-200", selected?.id === character.id ? "border-stone-900 bg-stone-900 text-stone-50" : "border-stone-300 bg-stone-50/30 hover:border-stone-700")}><p className={cn("detail-mono text-[8px]", selected?.id === character.id ? "text-stone-300" : "text-stone-500")}>{String(index + 1).padStart(2, "0")} / {character.path || uiText("ui.pages_Home_displayflow1.display3")}</p><div className="mt-3 flex items-center gap-2"><div className="h-8 w-8 overflow-hidden rounded-full bg-stone-200">{character.portrait && <img src={character.portrait} alt="" className="h-full w-full object-cover" />}</div><p className="truncate text-sm font-semibold">{character.name}</p></div></button>)}</div></section></>}
      {selected && (
        <section className="mt-8">
          {chromeVariant === "unified" && (
            <nav
              aria-label={navCopy.navAriaLabel}
              data-testid="home-section-nav"
              className="sticky top-0 z-30 -mx-4 mb-6 border-y border-stone-300 bg-stone-50/95 px-4 py-2 backdrop-blur-xs sm:mx-0"
            >
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {([
                  ["section-build", navCopy.build],
                  ["section-targets", navCopy.targets],
                  ["section-constellations", navCopy.constellations],
                  ["section-parties", navCopy.parties],
                  ["section-upgrades", navCopy.upgrades],
                  ["section-relics", navCopy.relics],
                ] as const).map(([id, label]) => {
                  const isActive = activeSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => jumpToSection(id)}
                      aria-current={isActive ? "true" : undefined}
                      className={cn(
                        "min-h-9 shrink-0 border px-3 text-xs font-medium transition-colors",
                        isActive
                          ? "border-stone-900 bg-stone-900 text-stone-50"
                          : "border-stone-300 bg-white/80 text-stone-700 hover:border-stone-900",
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}

          {gaugeVariant === "gauge" && (
            <section
              className="mb-7 border border-amber-800/40 bg-amber-50/70 p-4 sm:p-5"
              data-testid="upgrade-top-summary"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="detail-mono text-[9px] text-amber-800">{summaryCopy.eyebrow}</p>
                  <p className="display-serif mt-0.5 text-xl font-semibold text-stone-900">{summaryCopy.title}</p>
                </div>
                {activeRecommendations.length > 0 && selected.statsStatus !== "unavailable" && (
                  <p className="detail-mono text-[9px] text-stone-600">{summaryCopy.jumpHint}</p>
                )}
              </div>
              {selected.statsStatus === "unavailable" ? (
                <p className="mt-3 border-l-2 border-amber-800 pl-3 text-sm leading-6 text-stone-700">{t("comparisonPending")}</p>
              ) : activeRecommendations.length === 0 ? (
                <p className={cn("mt-3 border-l-2 pl-3 text-sm leading-6 text-stone-700", activeComparisons.length ? "border-emerald-800" : "border-amber-800")}>
                  {t(activeComparisons.length ? "allTargetsMet" : "noRegisteredTargets")}
                </p>
              ) : (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {activeRecommendations.slice(0, 3).map((item, index) => {
                    const digits = item.unit === "%" ? 1 : 0;
                    const eqAction = (selected.equipmentActions ?? []).find((action) => action.recommendationKey === item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => jumpToUpgradeCard(item.key)}
                        data-testid={`top-summary-card-${item.key}`}
                        className="flex flex-col items-start border border-amber-900/25 bg-stone-50/90 p-3 text-left transition-colors hover:border-amber-800 hover:bg-amber-50"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="detail-mono text-[10px] text-amber-800">
                            {String(index + 1).padStart(2, "0")} / {priorityLabel(item.priority)}
                          </span>
                          <span className="text-xs font-semibold text-rose-800">
                            -{item.deficit.toFixed(digits)}{item.unit}
                          </span>
                        </div>
                        <p className="mt-1.5 font-serif text-base font-semibold text-stone-900">{item.label}</p>
                        <p className="mt-0.5 text-[11px] text-stone-600">
                          {t("current")} {item.current.toFixed(digits)}{item.unit} → {item.target}{item.unit}
                        </p>
                        {eqAction && (
                          <p className="mt-1.5 text-[11px] font-medium text-amber-900">
                            {actionSlotLabel(eqAction)}：{eqAction.desiredStat}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <div id="section-build" className="grid gap-7 scroll-mt-20 lg:grid-cols-[.78fr_1.22fr]">
            <aside data-surface="dark" className="relative min-h-[390px] overflow-hidden bg-stone-900 p-6 text-stone-50 sm:p-8">
              {selected.portrait && <img src={selected.portrait} alt="" className="absolute inset-0 h-full w-full object-cover object-top opacity-55 mix-blend-screen" />}
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/50 to-stone-800/10" />
              <div className="relative flex h-full min-h-[340px] flex-col justify-between">
                <div className="flex justify-between"><p className="detail-mono text-[9px] text-stone-300">{t("selectedRecord")}</p><p className="detail-mono text-[9px] text-stone-300">{uiText("ui.pages_Home_brand1.literal6")}{selected.level ?? "—"} / {activeGame.characterRank}{selected.rank ?? 0}</p></div>
                <div><div className="mb-3 flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: selected.elementColor ?? "#c28a42" }} /><span className="detail-mono text-[9px] text-stone-200">{selected.element} / {selected.path}</span></div><h2 className="display-serif text-5xl font-semibold tracking-tight">{selected.name}</h2>{selected.identity && <div className="mt-3 space-y-1 border-l border-amber-200/70 pl-3"><p className="detail-mono text-[9px] text-stone-300">{uiText("ui.pages_Home_brand1.literal7")}{selected.identity.key}</p>{selected.identity.variantOf && <p className="text-[11px] leading-5 text-amber-100">{uiFormat("ui.home.identity.variant", { name: selected.identity.variantOf }, language)}</p>}{!selected.identity.resolved && <p className="text-[11px] leading-5 text-amber-100">{uiDictionary({
  "text": "ui.pages_Home_residual1.dictionary1.text"
})[language].text}</p>}</div>}<p className="mt-3 max-w-sm font-serif text-sm leading-6 text-stone-200">{selected.guide.headline}</p></div>
              </div>
            </aside>
            <div className="paper-card border border-stone-300 p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4"><div><p className="detail-mono text-[9px] text-amber-800">{t("currentProfile")}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{t("currentBuild")}</h3></div><ArrowDownRight className="h-5 w-5" /></div><div className="editorial-rule mt-6" />
              <div className="mt-6 grid gap-6 sm:grid-cols-2"><div><p className="detail-mono text-[9px] text-stone-500">{t("currentEquipment")} / {equipmentLabel}</p>{selected.lightCone ? <div className="mt-3 flex gap-3"><div className="h-14 w-11 shrink-0 bg-stone-200">{selected.lightCone.icon && <img src={selected.lightCone.icon} alt="" className="h-full w-full object-contain" />}</div><div><p className="font-serif font-semibold">{selected.lightCone.name}</p><p className="detail-mono mt-1 text-[9px] text-stone-500">{uiText("ui.pages_Home_brand1.literal8")}{selected.lightCone.level ?? "—"} / {activeGame.weaponRank}{selected.lightCone.rank ?? "—"}</p></div></div> : <p className="mt-3 text-sm text-stone-500">{t("currentEquipment")} —</p>}</div><div><p className="detail-mono text-[9px] text-stone-500">{game === "zzz" ? t("estimatedFinalStats") : t("currentStats")}</p><div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2">{selected.allStats.slice(0, 12).map((stat) => <p key={stat.name} className="flex min-w-0 items-baseline justify-between gap-2 border-b border-stone-200 pb-1 text-xs"><span className="min-w-0 text-stone-500">{stat.name}</span><span className="shrink-0 font-semibold text-stone-900">{stat.display}</span></p>)}</div>{statsNote && <p className="mt-3 border-l-2 border-amber-700 pl-3 text-[11px] leading-5 text-stone-600">{statsNote}</p>}</div></div>
            </div>
          </div>
          <div id="section-targets" className="mt-7 grid gap-7 scroll-mt-20 lg:grid-cols-[1.22fr_.78fr]">
            <section className="paper-card border border-stone-300 p-5 sm:p-8"><div><p className="detail-mono text-[9px] text-amber-800">{t("targetMatrix")}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{t("targetMatrix")}</h3></div><p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">{language === "ja" && game === "zzz" ? uiText("ui.home.zzz.statsNote") : game === "hsr" ? statsNote ?? t("targetDescription") : t("targetDescription")}</p>{selected.guide.targetContext && <p className="mt-4 border-l-2 border-amber-700 bg-amber-50/70 py-2 pl-3 text-xs leading-5 text-stone-700"><span className="detail-mono mr-2 text-[9px] text-amber-800">{t("individualPriority")}</span>{selected.guide.targetContext}</p>}<div className="mt-4 border-y border-stone-200 py-3 text-[10px] leading-5 text-stone-600"><p><span className="detail-mono mr-2 text-[9px] text-amber-800">{t("guideDataAsOf")}</span>{selected.guide.dataAsOf ?? "—"}{uiText("ui.pages_Home_brand1.literal9")}</p><p><span className="detail-mono mr-2 text-[9px] text-amber-800">{t("lastCurated")}</span>{selected.guide.updatedAt ?? "—"}{uiText("ui.pages_Home_brand1.literal10")}</p>{selected.guide.sourceLabel && <p><span className="detail-mono mr-2 text-[9px] text-amber-800">{t("referenceScope")}</span>{selected.guide.sourceLabel}</p>}</div>{gaugeVariant === "gauge" ? <StatGauge comparisons={activeComparisons} baseComparisons={selected.comparisons} statsUnavailable={selected.statsStatus === "unavailable"} tierLabel={tierLabel} onSelectMetric={jumpToUpgradeCard} /> : <><div className="mt-6 hidden overflow-x-auto sm:block"><table className="w-full min-w-[560px] border-collapse text-left"><thead><tr className="border-y border-stone-400"><th className="py-3 detail-mono text-[9px] font-medium text-stone-500">{t("stat")}</th><th className="py-3 text-right detail-mono text-[9px] font-medium text-stone-500">{t("current")}</th>{TIERS.map((tier) => <th key={tier} className="py-3 text-right detail-mono text-[9px] font-medium text-stone-500">{tierLabel(tier)}</th>)}</tr></thead><tbody>{activeComparisons.map((comparison) => <tr key={comparison.key} className="border-b border-stone-200"><td className="py-4 font-serif font-semibold">{comparison.label}</td><td className="py-4 text-right font-semibold">{comparison.currentDisplay}</td>{TIERS.map((tier) => <td key={tier} className="py-4"><div className="flex items-center justify-end gap-2"><span className={cn("text-xs", comparison.achieved[tier] === false ? "text-rose-800" : "text-stone-700")}>{comparison.targets[tier]}{comparison.unit}</span><TierMark passed={comparison.achieved[tier]} /></div></td>)}</tr>)}</tbody></table></div><div className="mt-5 space-y-3 sm:hidden">{activeComparisons.map((comparison) => <article key={comparison.key} className="border-t border-stone-300 pt-4"><div className="flex items-end justify-between gap-3"><p className="font-serif text-lg font-semibold">{comparison.label}</p><p className="text-lg font-bold">{comparison.currentDisplay}</p></div><div className="mt-3 grid grid-cols-3 gap-2">{TIERS.map((tier) => <div key={tier} className="border border-stone-200 bg-stone-50/70 p-2"><p className="detail-mono text-[8px] text-stone-500">{tierLabel(tier)}</p><div className="mt-1 flex items-center justify-between gap-1"><span className={cn("text-xs font-medium", comparison.achieved[tier] === false ? "text-rose-800" : "text-stone-700")}>{comparison.targets[tier]}{comparison.unit}</span><TierMark passed={comparison.achieved[tier]} /></div></div>)}</div></article>)}</div></>}</section>
            <section data-surface="dark" className="border border-stone-900 bg-amber-950 p-6 text-stone-50 sm:p-8"><p className="detail-mono text-[9px] text-amber-200">{t("curatedRecommendation")}</p><h3 className="display-serif mt-2 text-3xl font-semibold">{t("curatedRecommendation")}</h3><div className="mt-6 space-y-5"><div className="border-l border-amber-300 pl-4"><p className="detail-mono text-[9px] text-amber-200">{activeGame.setPrimary.toUpperCase()}</p><p className="mt-1 font-serif text-lg">{selected.guide.relicSet}</p></div><div className="border-l border-amber-300 pl-4"><p className="detail-mono text-[9px] text-amber-200">{activeGame.setSecondary.toUpperCase()}</p><p className="mt-1 font-serif text-lg">{selected.guide.planarSet}</p></div></div><div className="mt-8 border-t border-amber-200/40 pt-5"><p className="detail-mono text-[9px] text-amber-200">{t("mainStats")}</p><div className="mt-3 space-y-2">{selected.guide.mainStats.map((stat) => <div key={stat.slot} className="flex items-start justify-between gap-4 text-sm"><span className="text-stone-300">{stat.slot}</span><span className="text-right font-semibold">{stat.value}</span></div>)}</div></div></section>
          </div>
          <section id="section-constellations" data-surface="dark" className="mt-7 scroll-mt-20 border border-stone-900 bg-stone-900 p-5 text-stone-50 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="detail-mono text-[9px] text-amber-200">{constellationUi.eyebrow}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{constellationUi.title}</h3></div>{selected.constellations && <p className="detail-mono text-[9px] text-stone-300">{localText(selected.constellations.rankLabel, language)} {selected.constellations.acquiredRank}/6</p>}</div>{progressionVariant === "stepper" ? <ProgressionStepper game={game} tone="dark" mode="lookup" profile={selected.constellations} resetKey={selected.id} emptyText={constellationUi.noData} note={constellationUi.battleNote} footnoteLabels={{ version: constellationUi.version, asOf: constellationUi.asOf, updated: constellationUi.updated, source: constellationUi.source }} /> : selected.constellations?.dataStatus === "curated" ? <><p className="mt-3 text-sm leading-6 text-stone-200">{constellationUi.battleNote}</p><div className="mt-5 grid gap-3 lg:grid-cols-2">{selected.constellations.effects.filter((item) => item.level <= selected.constellations!.acquiredRank).map((item) => <article key={item.level} className="border border-stone-700 bg-stone-800/70 p-4"><p className="detail-mono text-[9px] text-amber-200">{constellationUi.unlocked} / {localText(selected.constellations!.rankLabel, language)} {item.level}</p><h4 className="mt-2 font-serif text-lg font-semibold">{localText(item.name, language)}</h4><p className="mt-2 text-xs leading-5 text-stone-200">{localText(item.description, language)}</p>{item.targetChanges?.map((change) => <div key={change.key} className="mt-3 border-l border-amber-200 pl-3"><p className="detail-mono text-[8px] text-amber-200">{constellationUi.target} / {localText(change.label, language)} {change.targets["目標"]}{change.unit}</p><p className="mt-1 text-[11px] leading-5 text-stone-300">{localText(change.reason, language)}</p></div>)}{item.caution && <p className="mt-3 border-l border-rose-300 pl-3 text-[11px] leading-5 text-rose-100">{localText(item.caution, language)}</p>}</article>)}</div><details className="mt-4 border border-stone-700"><summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-amber-100">{constellationUi.locked}</summary><div className="grid gap-3 border-t border-stone-700 p-4 lg:grid-cols-2">{selected.constellations.effects.filter((item) => item.level > selected.constellations!.acquiredRank).map((item) => <article key={item.level} className="border border-stone-700 bg-stone-800/40 p-4"><p className="detail-mono text-[9px] text-stone-400">{localText(selected.constellations!.rankLabel, language)} {item.level}</p><h4 className="mt-2 font-serif text-base font-semibold">{localText(item.name, language)}</h4><p className="mt-2 text-xs leading-5 text-stone-300">{localText(item.description, language)}</p>{item.caution && <p className="mt-3 border-l border-rose-300 pl-3 text-[11px] leading-5 text-rose-100">{localText(item.caution, language)}</p>}</article>)}</div></details><div className="mt-4 border-t border-stone-700 pt-3 text-[10px] leading-5 text-stone-300"><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{constellationUi.version}</span>{selected.constellations.gameVersion}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{constellationUi.asOf}</span>{selected.constellations.dataAsOf}{uiText("ui.pages_Home_brand1.literal11")}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{constellationUi.updated}</span>{selected.constellations.updatedAt}{uiText("ui.pages_Home_brand1.literal12")}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{constellationUi.source}</span><a className="underline underline-offset-2 hover:text-amber-100" href={selected.constellations.sourceUrl} target="_blank" rel="noreferrer">{localText(selected.constellations.sourceLabel, language)}</a></p></div></> : <p className="mt-5 border-l border-amber-200 pl-3 text-sm leading-6 text-stone-200">{constellationUi.noData}</p>}</section>
          <section id="section-parties" data-surface="dark" className="mt-7 scroll-mt-20 border border-stone-900 bg-stone-900 p-5 text-stone-50 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="detail-mono text-[9px] text-amber-200">{partyUi.eyebrow}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{partyUi.title}</h3></div>{selected.partyRecommendations?.options.length ? <p className="detail-mono text-[9px] text-stone-300">{partyUi.version} {selected.partyRecommendations.gameVersion}</p> : null}</div>{formationVariant === "formation" ? <HomePartyFormation game={game} options={selected.partyRecommendations?.options ?? []} selectedId={selectedParty?.id ?? ""} onSelect={setSelectedPartyId} selectedName={selected.name} baseTargets={selected.comparisons} language={language} labels={partyUi} ownedKeys={roster.ownedSet} onSelectMember={openMemberPreview} /> : selected.partyRecommendations?.options.length ? <><div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={partyUi.select}>{selected.partyRecommendations.options.map((option) => <button type="button" key={option.id} onClick={() => setSelectedPartyId(option.id)} className={cn("min-w-28 border px-3 py-2 text-left transition-colors", selectedParty?.id === option.id ? "border-amber-200 bg-amber-100 text-stone-950" : "border-stone-600 text-stone-200 hover:border-stone-300")} aria-pressed={selectedParty?.id === option.id}><p className="detail-mono text-[8px] opacity-70">{uiText("ui.pages_Home_brand1.literal13")}{String(option.rank).padStart(2, "0")}</p><p className="mt-1 text-xs font-semibold">{localText(option.title, language)}</p></button>)}</div>{selectedParty && <div className="mt-6 grid gap-6 lg:grid-cols-[.92fr_1.08fr]"><div><p className="detail-mono text-[9px] text-amber-200">{partyUi.members}</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{selectedParty.members.map((partyMember) => <div key={`${partyMember.name.ja}-${partyMember.role.ja}`} className="border border-stone-700 bg-stone-800/70 p-3"><p className="detail-mono text-[8px] text-stone-400">{localText(partyMember.role, language)}</p><p className="mt-1 font-serif text-base font-semibold">{localText(partyMember.name, language)}</p></div>)}</div><div className="mt-5 border-t border-stone-700 pt-4"><p className="detail-mono text-[9px] text-amber-200">{partyUi.synergy}</p><ul className="mt-2 space-y-2 text-sm leading-6 text-stone-200">{selectedParty.synergy.map((synergy, index) => <li key={index} className="border-l border-amber-200 pl-3">{localText(synergy, language)}</li>)}</ul></div></div><div><p className="detail-mono text-[9px] text-amber-200">{partyUi.targets}</p><p className="mt-2 text-sm leading-6 text-stone-200">{localText(selectedParty.targetSummary, language)}</p>{selectedParty.targetChanges.length ? <div className="mt-4 space-y-3">{selectedParty.targetChanges.map((change) => <div key={change.key} className="border border-amber-200/30 bg-amber-50/10 p-3"><div className="flex items-center justify-between gap-3"><p className="font-serif font-semibold text-amber-100">{localText(change.label, language)}</p><p className="detail-mono text-[9px] text-amber-200">{t("target")} {change.targets["目標"]}{change.unit}</p></div><p className="mt-2 text-xs leading-5 text-stone-200">{localText(change.reason, language)}</p></div>)}</div> : <p className="mt-4 border-l border-amber-200 pl-3 text-xs leading-5 text-stone-300">{partyUi.battleNote}</p>}<div className="mt-5 border-t border-stone-700 pt-3 text-[10px] leading-5 text-stone-300"><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{partyUi.version}</span>{selectedParty.gameVersion}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{partyUi.dataAsOf}</span>{selectedParty.dataAsOf}{uiText("ui.pages_Home_brand1.literal14")}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{partyUi.updated}</span>{selectedParty.updatedAt}{uiText("ui.pages_Home_brand1.literal15")}</p><p><span className="detail-mono mr-2 text-[8px] text-amber-200">{partyUi.source}</span><a className="underline underline-offset-2 hover:text-amber-100" href={selectedParty.sourceUrl} target="_blank" rel="noreferrer">{localText(selectedParty.sourceLabel, language)}</a></p>{selectedParty.communitySources.map((source) => <div key={source.url} className="mt-3 border-l border-stone-600 pl-3"><p className="detail-mono text-[8px] text-amber-200">{partyUi.community} / {partyUi.checked} {source.checkedAt}{uiText("ui.pages_Home_brand1.literal16")}</p><a className="mt-1 block underline underline-offset-2 hover:text-amber-100" href={source.url} target="_blank" rel="noreferrer">{localText(source.label, language)}</a><p className="mt-1 text-[10px] leading-4 text-stone-300">{localText(source.note, language)}</p></div>)}</div></div></div>}</> : <p className="mt-5 border-l border-amber-200 pl-3 text-sm leading-6 text-stone-200">{partyUi.noData}</p>}</section>
          <section id="section-upgrades" className="mt-7 scroll-mt-20 border border-amber-800 bg-amber-50/70 p-5 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="detail-mono text-[9px] text-amber-800">{t("nextUpgrade")}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{t("nextUpgrade")}</h3></div><p className="detail-mono text-[9px] text-stone-600">{t("relativeDeficit")}</p></div>{gaugeVariant === "gauge" ? <UpgradePriorities recommendations={activeRecommendations} equipmentActions={selected.equipmentActions ?? []} statsUnavailable={selected.statsStatus === "unavailable"} hasComparisons={activeComparisons.length > 0} rationale={recommendationRationale} priorityLabel={priorityLabel} actionLabel={actionLabel} actionSlotLabel={actionSlotLabel} actionReason={actionReason} highlightedKey={highlightedUpgradeKey} /> : selected.statsStatus === "unavailable" ? <p className="mt-5 border-l-2 border-amber-800 pl-3 text-sm leading-6 text-stone-700">{t("comparisonPending")}</p> : activeRecommendations.length ? <div className="mt-6 grid gap-3 md:grid-cols-3">{activeRecommendations.map((item, index) => { const equipmentAction = (selected.equipmentActions ?? []).find((action) => action.recommendationKey === item.key); return <article key={item.key} className="border border-amber-900/30 bg-stone-50/80 p-4"><div className="flex items-center justify-between gap-3"><p className="detail-mono text-[9px] text-amber-800">{String(index + 1).padStart(2, "0")} / {priorityLabel(item.priority)}</p><span className="text-xs font-semibold text-rose-800">-{item.deficit.toFixed(item.unit === "%" ? 1 : 0)}{item.unit}</span></div><h4 className="mt-3 font-serif text-xl font-semibold">{item.label}</h4><p className="mt-2 text-xs leading-5 text-stone-600">{t("current")} {item.current.toFixed(item.unit === "%" ? 1 : 0)}{item.unit}　→　{t("target")} {item.target}{item.unit}</p><p className="mt-2 text-xs leading-5 text-stone-700">{language === "ja" ? item.rationale : uiFormat("ui.pages_Home_displayflow1.display4", {v0:String(t("target")),v1:String(item.target),v2:String(item.unit),v3:String(item.deficit.toFixed(item.unit === "%" ? 1 : 0)),v4:String(item.unit)})}</p>{equipmentAction && <div className="mt-4 border-t border-amber-900/20 pt-3"><p className="detail-mono text-[9px] text-amber-800">{t("equipmentAction")} / {actionLabel(equipmentAction.action)}</p><p className="mt-1 font-serif text-base font-semibold text-stone-900">{actionSlotLabel(equipmentAction)}：{equipmentAction.desiredStat}</p><p className="mt-1 text-[11px] leading-5 text-stone-600">{actionReason(equipmentAction)}</p></div>}</article>; })}</div> : <p className={`mt-5 border-l-2 pl-3 text-sm leading-6 text-stone-700 ${activeComparisons.length ? "border-emerald-800" : "border-amber-800"}`}>{t(activeComparisons.length ? "allTargetsMet" : "noRegisteredTargets")}</p>}</section>
          <section id="section-relics" className="mt-7 scroll-mt-20 paper-card border border-stone-300 p-6 sm:p-8"><div className="flex items-end justify-between"><div><p className="detail-mono text-[9px] text-amber-800">{t("equippedSets")}</p><h3 className="display-serif mt-1 text-3xl font-semibold">{t("equippedSets")} / {primarySetLabel}</h3></div><p className="detail-mono text-[9px] text-stone-500">{selected.relics.length.toString().padStart(2, "0")} {t("pieces")}</p></div><div className="mt-7 grid gap-x-6 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">{selected.relics.map((relic) => <RelicCard key={relic.id} relic={relic} />)}</div></section>
        </section>
      )}
    </main>
    <footer className="container flex flex-wrap items-center justify-end gap-3 border-t border-stone-300 py-5">
      <TranslationFeedbackModal pagePath="/" triggerTestId="home-footer-feedback-trigger" />
    </footer>
    {previewTarget && (
      <CharacterQuickPreviewSheet
        open
        game={game}
        memberName={previewTarget.name}
        roleLabel={previewTarget.roleLabel}
        identityKey={previewTarget.identityKey}
        onClose={closeMemberPreview}
      />
    )}
  </div>;
}
