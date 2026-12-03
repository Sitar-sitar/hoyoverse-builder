import { uiDictionary } from "@/content/ui";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import React from "react";

export type SetupGuideGame = "hsr" | "genshin" | "zzz";

const setupCopy = uiDictionary({
  hsrStep1: "ui.pages_Home.errorRecovery.setupHsrStep1",
  hsrStep2: "ui.pages_Home.errorRecovery.setupHsrStep2",
  hsrStep3: "ui.pages_Home.errorRecovery.setupHsrStep3",
  genshinStep1: "ui.pages_Home.errorRecovery.setupGenshinStep1",
  genshinStep2: "ui.pages_Home.errorRecovery.setupGenshinStep2",
  genshinStep3: "ui.pages_Home.errorRecovery.setupGenshinStep3",
  zzzStep1: "ui.pages_Home.errorRecovery.setupZzzStep1",
  zzzStep2: "ui.pages_Home.errorRecovery.setupZzzStep2",
  zzzStep3: "ui.pages_Home.errorRecovery.setupZzzStep3",
  versionNote: "ui.pages_Home.errorRecovery.setupVersionNote",
  syncWait: "ui.pages_Home.errorRecovery.setupSyncWait",
});

export function ProfileSetupGuide({
  game,
  includeSyncWait = false,
  compact = false,
}: {
  game: SetupGuideGame;
  includeSyncWait?: boolean;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const text = setupCopy[language];
  const steps =
    game === "hsr"
      ? [text.hsrStep1, text.hsrStep2, text.hsrStep3]
      : game === "genshin"
        ? [text.genshinStep1, text.genshinStep2, text.genshinStep3]
        : [text.zzzStep1, text.zzzStep2, text.zzzStep3];

  return (
    <div data-testid="profile-setup-guide" data-game={game} className={cn(compact ? "mt-3" : "mt-3")}>
      <ol className="space-y-1.5 text-xs leading-5 text-stone-700">
        {steps.map((step, index) => (
          <li key={index} className="flex items-start gap-2">
            <span className="detail-mono mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center border border-amber-800/50 bg-amber-50 text-[10px] font-semibold text-amber-900">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {includeSyncWait && <p className="mt-2.5 text-xs leading-5 text-stone-700">{text.syncWait}</p>}
      <p className="mt-1.5 text-[11px] leading-4 text-stone-500">{text.versionNote}</p>
    </div>
  );
}
