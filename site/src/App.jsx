import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { CopyFeedback } from "@/components/Feedback.jsx";
import { IS_LOCAL, STORE_URL } from "@/config.js";
import { focusOn } from "@/focus.js";
import { openLibrary, showSavedGames } from "@/library/library.js";
import { hasPlayers, readLanguage, readPlayers, saveLanguage } from "@/storage/saved.js";
import { BoardsContext, useBoards } from "@/hooks/useBoards.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { gamesAddress, redirect, useLocation } from "@/hooks/useLocation.js";
import { useOpenPage } from "@/hooks/usePageTitle.js";
import { TextContext, useText } from "@/hooks/useText.js";
import { AboutPage } from "@/pages/AboutPage.jsx";
import { GamePage } from "@/pages/game/GamePage.jsx";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { HomePage } from "@/pages/HomePage.jsx";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { ReplayPage } from "@/pages/ReplayPage.jsx";
import { PrivacyPage } from "@/pages/PrivacyPage.jsx";
import { countUse } from "@/usage/usage.js";
import { createText, detectLanguage, isLanguage, LANGUAGES, otherLanguages } from "@/text/index.js";
import "./App.css";

const GAME_PATH = /^\/(chesscom|lichess)\/([\w-]+)\/?$/;
const PAGES_ABOUT_YOUR_GAMES = ["/games", "/practice", "/replay"];
const PAGES = {
  "/": { Page: HomePage, use: "openHome" },
  "/games": { Page: GamesPage, use: "openList" },
  "/replay": { Page: ReplayPage, use: "openPractice" },
  "/practice": { Page: PracticePage, use: "openParts" },
  "/about": { Page: AboutPage },
  "/privacy": { Page: PrivacyPage },
};

function nameOf(path, flags) {
  if (GAME_PATH.test(path)) return flags.has("example") ? "openExample" : "openGame";
  return PAGES[path]?.use;
}

export function App() {
  const { players } = useLibrary();
  const isPlayerKnown = players.length > 0 || hasPlayers();
  const location = useLocation();
  const { hash } = location;
  const address = location.path.replace(/(?<=.)\/$/, "");
  const needsPlayer = PAGES_ABOUT_YOUR_GAMES.includes(address) && !isPlayerKnown;
  const path = needsPlayer ? "/" : address;
  const boards = useBoards({ path, hash });
  const [chosen, setChosen] = useState(readLanguage);
  const code = isLanguage(chosen) ? chosen : detectLanguage();
  const text = useMemo(() => createText(code), [code]);
  const { t } = text;
  const main = useRef(null);
  const shownPath = useRef(path);

  useLayoutEffect(() => {
    if (shownPath.current === path) return;
    shownPath.current = path;
    if (!main.current.contains(document.activeElement)) focusOn(main.current);
  }, [path]);

  useLayoutEffect(() => {
    if (needsPlayer) redirect("/");
  }, [needsPlayer]);

  useEffect(() => {
    if (path === "/") {
      showSavedGames(readPlayers());
      return undefined;
    }
    openLibrary(readPlayers());
    if (path !== "/games") return undefined;
    const lookForGames = () => document.visibilityState === "visible" && openLibrary(readPlayers());
    document.addEventListener("visibilitychange", lookForGames);
    return () => document.removeEventListener("visibilitychange", lookForGames);
  }, [path]);

  useEffect(() => {
    const page = nameOf(path, new URLSearchParams(window.location.hash.slice(1)));
    if (page) countUse(page);
  }, [path]);

  useLayoutEffect(() => {
    document.documentElement.lang = code;
    document.title = t("homeTitle");
  }, [code, t]);

  return (
    <TextContext value={text}>
      <BoardsContext value={boards}>
        <div className="page">
          <header className="header">
            <Link href="/" className="brand">
              <img src="/logo.png" alt="" width="32" height="32" />
              <span>{t("name")}</span>
            </Link>
            {isPlayerKnown && (
              <nav>
                <Link href={gamesAddress()} aria-current={path === "/games" ? "page" : undefined}>
                  {t("yourGames")}
                </Link>
                <Link href="/practice" aria-current={path === "/practice" ? "page" : undefined}>
                  {t("practice")}
                </Link>
              </nav>
            )}
          </header>
          <OpenPage />
          <main ref={main}>
            <ErrorBoundary key={path} fallback={<Failure />}>
              <PageAt path={path} />
            </ErrorBoundary>
          </main>
          <footer className="footer">
            <span>{t("notAffiliated")}</span>
            <div className="footer__links">
              <Link href="/about">{t("about")}</Link>
              <Link href="/privacy">{t("privacy")}</Link>
              <a href={STORE_URL} onClick={() => countUse("openStore")}>
                {t("extension")}
              </a>
              {otherLanguages(code).map((other) => (
                <button
                  key={other}
                  type="button"
                  className="link-button"
                  lang={other}
                  onClick={() => {
                    saveLanguage(other);
                    setChosen(other);
                  }}
                >
                  {LANGUAGES[other].name}
                </button>
              ))}
              {IS_LOCAL && <CopyFeedback key={path} />}
            </div>
          </footer>
        </div>
      </BoardsContext>
    </TextContext>
  );
}

const OpenPage = () => (
  <p className="visually-hidden" aria-live="polite">
    {useOpenPage()}
  </p>
);

function Failure() {
  const { t } = useText();
  return (
    <Message
      title={t("problem_unknown")}
      action={
        <button type="button" className="button button--main" onClick={() => window.location.reload()}>
          {t("reload")}
        </button>
      }
    >
      {t("problem_unknownWhy")}
    </Message>
  );
}

function PageAt({ path }) {
  const [, site, id] = path.match(GAME_PATH) ?? [];
  if (id) return <GamePage key={path} site={site} id={id} />;
  const { Page } = PAGES[path] ?? PAGES["/"];
  return <Page />;
}
