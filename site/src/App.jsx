import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { CopyFeedback } from "@/components/Feedback.jsx";
import { IS_LOCAL, STORE_URL } from "@/config.js";
import { openLibrary, showSavedGames } from "@/games/library.js";
import { readLanguage, readPlayers, saveLanguage } from "@/games/saved.js";
import { BoardsContext, useBoards } from "@/hooks/useBoards.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { gamesAddress, useLocation } from "@/hooks/useLocation.js";
import { TextContext, useText } from "@/hooks/useText.js";
import { AboutPage } from "@/pages/AboutPage.jsx";
import { GamePage } from "@/pages/GamePage.jsx";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { HomePage } from "@/pages/HomePage.jsx";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { PrivacyPage } from "@/pages/PrivacyPage.jsx";
import { countUse } from "@/usage.js";
import { createText, detectLanguage, LANGUAGES, otherLanguages } from "@/text/index.js";
import "./App.css";

const GAME_PATH = /^\/(chesscom|lichess)\/([\w-]+)\/?$/;
const LANGUAGE_NAMES = { en: "English", ru: "Русский" };

const PAGES = { "/": "openHome", "/games": "openList", "/practice": "openPractice" };
const nameOf = (path, flags) =>
  GAME_PATH.test(path) ? (flags.has("example") ? "openExample" : "openGame") : PAGES[path];

export function App() {
  const { path, query, hash } = useLocation();
  const boards = useBoards({ path, hash });
  const [chosen, setChosen] = useState(readLanguage);
  const code = [query.get("lang"), chosen].find((option) => option in LANGUAGES) ?? detectLanguage();
  const text = useMemo(() => createText(code), [code]);
  const { t } = text;
  const { players } = useLibrary();
  const hasPlayers = players.length > 0 || Object.values(readPlayers()).some(Boolean);

  useEffect(() => {
    if (path === "/") showSavedGames(readPlayers());
    else openLibrary(readPlayers());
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
              {t("name")}
            </Link>
            <nav>{hasPlayers && <Link href={gamesAddress()}>{t("yourGames")}</Link>}</nav>
          </header>
          <main>
            <ErrorBoundary key={path} fallback={<Failure />}>
              <Page path={path} />
            </ErrorBoundary>
          </main>
          <footer className="footer">
            <span>{t("notAffiliated")}</span>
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
                {LANGUAGE_NAMES[other]}
              </button>
            ))}
            {IS_LOCAL && <CopyFeedback key={path} />}
          </footer>
        </div>
      </BoardsContext>
    </TextContext>
  );
}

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

function Page({ path }) {
  const [, site, id] = path.match(GAME_PATH) ?? [];
  if (id) return <GamePage key={path} site={site} id={id} />;
  if (path === "/games") return <GamesPage />;
  if (path === "/practice") return <PracticePage />;
  if (path === "/about") return <AboutPage />;
  if (path === "/privacy") return <PrivacyPage />;
  return <HomePage />;
}
