import { uiDictionary, uiFormat } from "@/content/ui";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { AlertCircle, AlertTriangle, ArrowDownRight, CheckCircle2 } from "lucide-react";
import React from "react";

/**
 * 案 A: 目標マトリクスを達成ゲージで、次の強化を開閉式の装備提案付きで表示する
 * （設計: docs/実装設計書_表示デザインの管理画面切替_2026-09-13.md §4.4 A、G-A 確定）。
 * 比較・目標・優先順はページが計算済みの値をそのまま使い、ここでは表示用の集計と座標だけを計算する（D6 例外2・U17）。
 */

export type GaugeTier = "厳選" | "目標" | "妥協";
export const GAUGE_TIERS: GaugeTier[] = ["妥協", "目標", "厳選"];
const TIERS_HIGH_TO_LOW: GaugeTier[] = ["厳選", "目標", "妥協"];

export type GaugeComparison = {
  key: string;
  label: string;
  unit: string;
  current: number | null;
  currentDisplay: string;
  targets: Record<GaugeTier, number>;
  achieved: Record<GaugeTier, boolean | null>;
};

export type GaugeRecommendation = {
  key: string;
  label: string;
  unit: string;
  current: number;
  target: number;
  deficit: number;
  priority: "最優先" | "優先" | "次点";
  rationale: string;
};

export type GaugeEquipmentAction = {
  recommendationKey: string;
  action: "主ステータスを変更" | "サブステータスを厳選";
  slot: string;
  slotScope?: "specific" | "any";
  desiredStat: string;
};

export type GaugeSummary =
  | { kind: "unavailable" }
  | { kind: "empty" }
  | { kind: "ready"; metTarget: number; total: number; tier: GaugeTier | "below" | "pending" };

/** 全体の到達（U15）。未取得を含むと判定保留、0件と算出不能は指定文言に回す。 */
export function summarizeComparisons(comparisons: GaugeComparison[], statsUnavailable: boolean): GaugeSummary {
  if (statsUnavailable) return { kind: "unavailable" };
  if (!comparisons.length) return { kind: "empty" };
  const metTarget = comparisons.filter((comparison) => comparison.achieved["目標"] === true).length;
  const pending = comparisons.some((comparison) =>
    comparison.current === null || !Number.isFinite(comparison.current) || GAUGE_TIERS.some((tier) => comparison.achieved[tier] === null));
  if (pending) return { kind: "ready", metTarget, total: comparisons.length, tier: "pending" };
  const tier = TIERS_HIGH_TO_LOW.find((candidate) => comparisons.every((comparison) => comparison.achieved[candidate] === true));
  return { kind: "ready", metTarget, total: comparisons.length, tier: tier ?? "below" };
}

/** ゲージの右端（U16）。現在値と旧新の全ティアの有限値の最大×1.1。0以下・有限値なしは1。 */
export function gaugeMaximum(values: Array<number | null | undefined>) {
  const finite = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const max = finite.length ? Math.max(...finite) : 0;
  return max > 0 ? max * 1.1 : 1;
}

/** 座標だけを 0〜100% に収める。数値そのものは変えない。 */
export function gaugePercent(value: number, maximum: number) {
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return 0;
  return Math.min(100, Math.max(0, (value / maximum) * 100));
}

/** 変更前の目標と差があるときだけ、旧目標を返す。新しく加わったキーは null。 */
export function changedBaseTargets(comparison: GaugeComparison, baseComparisons: GaugeComparison[]) {
  const base = baseComparisons.find((item) => item.key === comparison.key);
  if (!base) return null;
  return GAUGE_TIERS.some((tier) => base.targets[tier] !== comparison.targets[tier]) ? base.targets : null;
}

export type GaugeRowStatus = "achieved" | "near" | "needsWork" | "unknown";

export function evaluateGaugeRowStatus(
  comparison: GaugeComparison,
): { status: GaugeRowStatus; delta: number | null; target: number } {
  const goalTier = TIERS_HIGH_TO_LOW[1]!;
  const target = comparison.targets[goalTier];
  const hasCurrent = comparison.current !== null && Number.isFinite(comparison.current);
  const goalAchieved = comparison.achieved[goalTier];
  if (!hasCurrent || goalAchieved === null) {
    return { status: "unknown", delta: null, target };
  }
  const current = comparison.current as number;
  const delta = current - target;
  if (goalAchieved) {
    return { status: "achieved", delta, target };
  }
  const deficit = Math.max(0, target - current);
  const ratio = target > 0 ? deficit / target : 1;
  return {
    status: ratio < 0.1 ? "near" : "needsWork",
    delta,
    target,
  };
}

export type StatGaugeProps = {
  comparisons: GaugeComparison[];
  baseComparisons: GaugeComparison[];
  statsUnavailable: boolean;
  tierLabel: (tier: GaugeTier) => string;
  onSelectMetric?: (key: string) => void;
};

export function StatGauge({ comparisons, baseComparisons, statsUnavailable, tierLabel, onSelectMetric }: StatGaugeProps) {
  const { t, language } = useLanguage();
  const summary = summarizeComparisons(comparisons, statsUnavailable);
  const gaugeUi = uiDictionary({
    statusAchieved: "ui.pages_Home.statGauge.statusAchieved",
    statusNear: "ui.pages_Home.statGauge.statusNear",
    statusNeedsWork: "ui.pages_Home.statGauge.statusNeedsWork",
    deltaExact: "ui.pages_Home.statGauge.deltaExact",
    jumpToUpgrade: "ui.pages_Home.statGauge.jumpToUpgrade",
  })[language];

  if (summary.kind === "unavailable") {
    return <p data-testid="stat-gauge-message" className="mt-6 border-l-2 border-amber-800 pl-3 text-sm leading-6 text-stone-700">{t("comparisonPending")}</p>;
  }
  if (summary.kind === "empty") {
    return <p data-testid="stat-gauge-message" className="mt-6 border-l-2 border-amber-800 pl-3 text-sm leading-6 text-stone-700">{t("noRegisteredTargets")}</p>;
  }

  const tierText = summary.tier === "pending" ? t("gaugePending") : summary.tier === "below" ? t("gaugeBelowBaseline") : tierLabel(summary.tier);
  const stateText = (value: boolean | null) => value === true ? t("gaugeAchieved") : value === false ? t("gaugeNotAchieved") : t("gaugeUnknown");

  return (
    <div className="mt-6" data-testid="stat-gauge">
      <dl className="flex flex-wrap gap-x-6 gap-y-2 border-y border-stone-300 py-3 text-sm">
        <div className="flex items-baseline gap-2">
          <dt className="detail-mono text-[11px] text-stone-500">{t("gaugeTargetsMet")}</dt>
          <dd className="font-serif text-lg font-semibold text-stone-900" data-testid="stat-gauge-met">{summary.metTarget} / {summary.total}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="detail-mono text-[11px] text-stone-500">{t("gaugeOverallTier")}</dt>
          <dd className="font-serif text-lg font-semibold text-stone-900" data-testid="stat-gauge-tier">{tierText}</dd>
        </div>
      </dl>

      <ul className="mt-2 divide-y divide-stone-200" aria-label={t("gaugeListLabel")}>
        {comparisons.map((comparison) => {
          const baseTargets = changedBaseTargets(comparison, baseComparisons);
          const hasCurrent = comparison.current !== null && Number.isFinite(comparison.current);
          const maximum = gaugeMaximum([
            hasCurrent ? comparison.current : null,
            ...GAUGE_TIERS.map((tier) => comparison.targets[tier]),
            ...(baseTargets ? GAUGE_TIERS.map((tier) => baseTargets[tier]) : []),
          ]);
          const currentPercent = hasCurrent ? gaugePercent(comparison.current as number, maximum) : null;
          const rowStatus = evaluateGaugeRowStatus(comparison);
          const digits = comparison.unit === "%" ? 1 : 0;
          const statusLabel =
            rowStatus.status === "achieved"
              ? gaugeUi.statusAchieved
              : rowStatus.status === "near"
                ? gaugeUi.statusNear
                : rowStatus.status === "needsWork"
                  ? gaugeUi.statusNeedsWork
                  : t("gaugeUnknown");
          const deltaText =
            rowStatus.delta === null
              ? ""
              : Math.abs(rowStatus.delta) < (digits === 1 ? 0.05 : 0.5)
                ? gaugeUi.deltaExact
                : rowStatus.delta > 0
                  ? uiFormat("ui.pages_Home.statGauge.deltaAhead", { delta: rowStatus.delta.toFixed(digits), unit: comparison.unit }, language)
                  : uiFormat("ui.pages_Home.statGauge.deltaShort", { delta: Math.abs(rowStatus.delta).toFixed(digits), unit: comparison.unit }, language);
          const currentText = hasCurrent ? comparison.currentDisplay : t("gaugeMissing");
          const meterValueText = uiFormat(
            "ui.pages_Home.statGauge.meterValueText",
            { current: currentText, target: String(rowStatus.target), unit: comparison.unit, status: statusLabel },
            language,
          );

          return (
            <li key={comparison.key} className="py-4" data-testid={`stat-gauge-row-${comparison.key}`}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-serif text-base font-semibold text-stone-900">{comparison.label}</p>
                  <span
                    data-testid={`stat-gauge-status-${comparison.key}`}
                    data-status={rowStatus.status}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold",
                      rowStatus.status === "achieved"
                        ? "border-emerald-700/30 bg-emerald-50 text-emerald-800"
                        : rowStatus.status === "near"
                          ? "border-amber-700/40 bg-amber-50 text-amber-900"
                          : rowStatus.status === "needsWork"
                            ? "border-rose-700/30 bg-rose-50 text-rose-800"
                            : "border-stone-300 bg-stone-100 text-stone-600",
                    )}
                  >
                    {rowStatus.status === "achieved" && <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    {rowStatus.status === "near" && <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    {rowStatus.status === "needsWork" && <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    <span>{statusLabel}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-stone-900" data-testid="stat-gauge-current">
                    <span className="detail-mono mr-2 text-[11px] font-normal text-stone-500">{t("current")}</span>
                    {currentText}
                  </p>
                  {deltaText && (
                    <span className="text-xs text-stone-600" data-testid={`stat-gauge-delta-${comparison.key}`}>
                      {deltaText}
                    </span>
                  )}
                  {onSelectMetric && (rowStatus.status === "near" || rowStatus.status === "needsWork") && (
                    <button
                      type="button"
                      onClick={() => onSelectMetric(comparison.key)}
                      data-testid={`stat-gauge-jump-${comparison.key}`}
                      className="inline-flex min-h-7 items-center gap-1 rounded-sm border border-stone-300 bg-stone-50 px-2 text-[11px] font-medium text-stone-800 transition-colors hover:border-stone-900 hover:bg-stone-100"
                    >
                      <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                      {gaugeUi.jumpToUpgrade}
                    </button>
                  )}
                </div>
              </div>

              <div
                role="meter"
                aria-label={comparison.label}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={hasCurrent ? (comparison.current as number) : 0}
                aria-valuetext={meterValueText}
                className="relative mt-3 h-3 rounded-sm border border-stone-300 bg-stone-100"
                data-testid="stat-gauge-bar"
              >
                {currentPercent !== null && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-y-0 left-0 rounded-l-[1px]",
                      rowStatus.status === "achieved"
                        ? "bg-emerald-700/30"
                        : rowStatus.status === "needsWork"
                          ? "bg-rose-700/25"
                          : "bg-amber-800/25",
                    )}
                    style={{ width: `${currentPercent}%` }}
                  />
                )}
                {baseTargets && GAUGE_TIERS.map((tier) => (
                  <span
                    key={`base-${tier}`}
                    aria-hidden="true"
                    data-testid="stat-gauge-base-mark"
                    className="absolute -inset-y-1 border-l-2 border-dotted border-stone-400"
                    style={{ left: `${gaugePercent(baseTargets[tier], maximum)}%` }}
                  />
                ))}
                {GAUGE_TIERS.map((tier) => (
                  <span
                    key={tier}
                    aria-hidden="true"
                    data-testid="stat-gauge-mark"
                    className={cn("absolute -inset-y-1 border-l-2", tier === "厳選" ? "border-stone-900" : tier === "目標" ? "border-amber-800" : "border-stone-500")}
                    style={{ left: `${gaugePercent(comparison.targets[tier], maximum)}%` }}
                  />
                ))}
                {currentPercent !== null && (
                  <span
                    aria-hidden="true"
                    data-testid="stat-gauge-marker"
                    className="absolute -inset-y-1.5 w-1 -translate-x-1/2 bg-stone-950"
                    style={{ left: `${currentPercent}%` }}
                  />
                )}
              </div>

              {/* 各目盛りの真下に値を置き、どの線が何を指すかを読めるようにする（2026-09-15 ユーザー決定 A）。目標は1段下げて隣と重ならないようにする。 */}
              <div aria-hidden="true" className="relative mt-1 h-8 text-[11px] leading-4" data-testid="stat-gauge-tick-labels">
                {GAUGE_TIERS.map((tier) => {
                  const left = gaugePercent(comparison.targets[tier], maximum);
                  return (
                    <span
                      key={tier}
                      data-testid={`stat-gauge-tick-${tier}`}
                      className={cn("absolute whitespace-nowrap font-mono", tier === "目標" ? "top-4 text-amber-800" : tier === "厳選" ? "top-0 text-stone-900" : "top-0 text-stone-500", left > 92 ? "-translate-x-full" : left < 8 ? "" : "-translate-x-1/2")}
                      style={{ left: `${left}%` }}
                    >
                      {comparison.targets[tier]}{comparison.unit}
                    </span>
                  );
                })}
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] leading-4">
                {GAUGE_TIERS.map((tier) => {
                  const achieved = comparison.achieved[tier];
                  return (
                    <div key={tier} className="min-w-0" data-testid={`stat-gauge-tier-${tier}`}>
                      <p className="detail-mono text-stone-500">{tierLabel(tier)}</p>
                      <p className="font-semibold text-stone-900">{comparison.targets[tier]}{comparison.unit}</p>
                      <p className={cn(achieved === false ? "text-rose-800" : achieved === true ? "text-emerald-800" : "text-stone-500")}>{stateText(achieved)}</p>
                      {baseTargets && baseTargets[tier] !== comparison.targets[tier] && (
                        <p className="text-stone-500">{t("gaugeBaseTarget")} {baseTargets[tier]}{comparison.unit}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type UpgradePrioritiesProps<R extends GaugeRecommendation, A extends GaugeEquipmentAction> = {
  recommendations: R[];
  equipmentActions: A[];
  statsUnavailable: boolean;
  hasComparisons: boolean;
  rationale: (item: R) => string;
  priorityLabel: (priority: R["priority"]) => string;
  actionLabel: (action: A["action"]) => string;
  actionSlotLabel: (action: A) => string;
  actionReason: (action: A) => string;
  highlightedKey?: string | null;
};

/** 次の強化。順位・不足量・理由は既存の算出結果をそのまま出し、装備提案だけを初期閉の details にする。 */
export function UpgradePriorities<R extends GaugeRecommendation, A extends GaugeEquipmentAction>({ recommendations, equipmentActions, statsUnavailable, hasComparisons, rationale, priorityLabel, actionLabel, actionSlotLabel, actionReason, highlightedKey }: UpgradePrioritiesProps<R, A>) {
  const { t } = useLanguage();
  if (statsUnavailable) {
    return <p className="mt-5 border-l-2 border-amber-800 pl-3 text-sm leading-6 text-stone-700">{t("comparisonPending")}</p>;
  }
  if (!recommendations.length) {
    return <p className={cn("mt-5 border-l-2 pl-3 text-sm leading-6 text-stone-700", hasComparisons ? "border-emerald-800" : "border-amber-800")}>{t(hasComparisons ? "allTargetsMet" : "noRegisteredTargets")}</p>;
  }
  return (
    <ol className="mt-6 grid gap-3 md:grid-cols-3" data-testid="upgrade-priorities">
      {recommendations.map((item, index) => {
        const digits = item.unit === "%" ? 1 : 0;
        const equipmentAction = equipmentActions.find((action) => action.recommendationKey === item.key);
        const isHighlighted = highlightedKey === item.key;
        return (
          <li
            key={item.key}
            id={`upgrade-card-${item.key}`}
            data-highlighted={isHighlighted ? "true" : undefined}
            className={cn(
              "min-w-0 scroll-mt-24 border p-4 transition-colors duration-300",
              isHighlighted
                ? "border-amber-700 bg-amber-100/90 ring-2 ring-amber-600/40"
                : "border-amber-900/30 bg-stone-50/80",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="detail-mono text-[11px] text-amber-800">{String(index + 1).padStart(2, "0")} / {priorityLabel(item.priority)}</p>
              <span className="text-xs font-semibold text-rose-800">-{item.deficit.toFixed(digits)}{item.unit}</span>
            </div>
            <h4 className="mt-3 font-serif text-xl font-semibold">{item.label}</h4>
            <p className="mt-2 text-xs leading-5 text-stone-600">{t("current")} {item.current.toFixed(digits)}{item.unit}　→　{t("target")} {item.target}{item.unit}</p>
            <p className="mt-2 text-xs leading-5 text-stone-700">{rationale(item)}</p>
            {equipmentAction && (
              <details className="mt-4 border-t border-amber-900/20 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-stone-900">
                  <span className="detail-mono mr-2 text-[11px] font-normal text-amber-800">{t("equipmentAction")} / {actionLabel(equipmentAction.action)}</span>
                  {actionSlotLabel(equipmentAction)}：{equipmentAction.desiredStat}
                </summary>
                <p className="mt-2 text-[11px] leading-5 text-stone-600">{actionReason(equipmentAction)}</p>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
