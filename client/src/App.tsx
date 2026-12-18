import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/_core/hooks/useAuth";
import { consumeLoginReturnPath } from "@/lib/loginReturnPath";
import NotFound from "@/pages/NotFound";
import { Route, Router as WouterRouter, Switch, useLocation } from "wouter";
import React, { Suspense, lazy, useEffect } from "react";
import DisplayPreviewBanner from "./components/DisplayPreviewBanner";
import ErrorBoundary from "./components/ErrorBoundary";
import GlobalCommandPalette from "./components/GlobalCommandPalette";
import PublicCatalogShortcut from "./components/PublicCatalogShortcut";
import { ThemeProvider } from "./contexts/ThemeContext";
import PublishedLanguageProvider from "./contexts/PublishedLanguageProvider";
import { DisplaySettingsProvider, useDisplaySettings, useDisplayVariant } from "./contexts/DisplaySettingsContext";

// 画面はルート単位で遅延読み込みする（設計: docs/修正設計書_Pagesのルート単位コード分割_2026-09-10.md）。
// NotFound は catch-all で小さいため同期のまま（遅延にすると 404 の前にフォールバックが一瞬出る）。
const Home = lazy(() => import("./pages/Home"));
const CharacterCatalog = lazy(() => import("./pages/CharacterCatalog"));
const GuideHistory = lazy(() => import("./pages/GuideHistory"));
const Glossary = lazy(() => import("./pages/Glossary"));
const TranslationFeedback = lazy(() => import("./pages/TranslationFeedback"));
const AdminHome = lazy(() => import("./pages/AdminHome"));
const FeedbackAdmin = lazy(() => import("./pages/FeedbackAdmin"));
const DisplaySettingsAdmin = lazy(() => import("./pages/DisplaySettingsAdmin"));
const LanguageSettingsAdmin = lazy(() => import("./pages/LanguageSettingsAdmin"));
const AdminLogoutButton = lazy(() => import("./components/AdminLogoutButton"));

/** Keep admin-only content out of the public route's initial module graph. */
function AdminLogoutGate() {
  const [location] = useLocation();
  if (!location.startsWith("/admin/") || location === "/admin") return null;
  return <Suspense fallback={null}><AdminLogoutButton /></Suspense>;
}

function CommandPaletteGate() {
  const chromeVariant = useDisplayVariant("siteChrome");
  if (chromeVariant !== "unified") return null;
  return <GlobalCommandPalette />;
}

/** テーマを切り替えられる公開画面（案 E-2）。管理画面と 404 はライト固定。 */
export const THEME_SWITCHABLE_PATHS = ["/", "/characters", "/glossary", "/updates", "/feedback"] as const;

/**
 * 公開4画面かつ colorTheme = switchable のときだけ、利用者の好みのテーマを有効にする（設計 §4.4 E-2、DR-03）。
 * Provider に key を付けないため、切り替えても言語・UID・選択などの状態は保たれる。
 */
export function ThemeGate({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const colorTheme = useDisplayVariant("colorTheme");
  const normalizedLocation = location === "/" ? "/" : location.replace(/\/+$/, "") || "/";
  const switchable = colorTheme === "switchable" && (THEME_SWITCHABLE_PATHS as readonly string[]).includes(normalizedLocation);
  return <ThemeProvider switchable={switchable}>{children}</ThemeProvider>;
}

/** 画面チャンクの取得中に描く外枠だけのプレースホルダ。文言を出すと初回表示でちらつくため空にする。 */
function RouteFallback() {
  return <div className="min-h-screen" aria-busy="true" />;
}

function Router() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, loading } = useAuth();
  // 前回値が無い初回訪問だけ、公開中の見せ方を最大600ms待ってから描く（設計 §4.2.3）。
  const { ready } = useDisplaySettings();

  useEffect(() => {
    if (loading || !isAuthenticated) return;
    const returnTo = consumeLoginReturnPath();
    if (returnTo && !window.location.pathname.endsWith(returnTo)) {
      setLocation(returnTo);
    }
  }, [isAuthenticated, loading, setLocation]);

  if (!ready) return <RouteFallback />;

  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <Switch>
          <Route path={"/"} component={Home} />
          <Route path={"/characters"} component={CharacterCatalog} />
          <Route path={"/glossary"} component={Glossary} />
          <Route path={"/updates"} component={GuideHistory} />
          <Route path={"/feedback"} component={TranslationFeedback} />
          <Route path={"/admin"} component={AdminHome} />
          <Route path={"/admin/feedback"} component={FeedbackAdmin} />
          <Route path={"/admin/display"} component={DisplaySettingsAdmin} />
          <Route path={"/admin/languages"} component={LanguageSettingsAdmin} />
          <Route path={"/404"} component={NotFound} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
      <PublicCatalogShortcut />
      <CommandPaletteGate />
    </>
  );
}

import MigrationPreviewBanner from "@/components/MigrationPreviewBanner";

function App() {
  const routerBase = import.meta.env.BASE_URL === "/"
    ? undefined
    : import.meta.env.BASE_URL.replace(/\/$/, "");

  return (
    <ErrorBoundary>
      <PublishedLanguageProvider>
        <DisplaySettingsProvider>
          <WouterRouter base={routerBase}>
            <ThemeGate>
              <TooltipProvider>
                <Toaster />
                <MigrationPreviewBanner />
                <DisplayPreviewBanner />
                <Router />
                <AdminLogoutGate />
              </TooltipProvider>
            </ThemeGate>
          </WouterRouter>
        </DisplaySettingsProvider>
      </PublishedLanguageProvider>
    </ErrorBoundary>
  );
}

export default App;
