import { lazy, Suspense, useEffect, useState } from "react";
import { App } from "./App";
import { identitySearch, readIdentity, rememberIdentity, type CharacterKey } from "./identity";
import { LoginView } from "./LoginView";
import { LibraryView } from "./LibraryView";
import { fetchLibrary, roomNeedsPlayer } from "./sessions";
import type { ClientRole } from "./deck/engine/types";
import "./companion.css";

const DeckScreen = lazy(() => import("./deck/DeckScreen").then((mod) => ({ default: mod.DeckScreen })));

type Route =
  | { kind: "map" }
  | { kind: "library" }
  | { kind: "game"; roomId: string; role: ClientRole; token: string };

function parseRoute(pathname: string, search: string): Route {
  const game = pathname.match(/^\/g\/([^/]+)\/?$/);
  if (game?.[1]) {
    const params = new URLSearchParams(search);
    const role = params.get("role");
    const token = params.get("token") || "";
    const allowed: ClientRole[] = ["storyteller", "player", "observer"];
    return {
      kind: "game",
      roomId: game[1],
      role: allowed.includes(role as ClientRole) ? (role as ClientRole) : "player",
      token,
    };
  }
  if (pathname === "/library") return { kind: "library" };
  return { kind: "map" };
}

export function CompanionShell() {
  const [location, setLocation] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));
  const [awaitingAction, setAwaitingAction] = useState(false);
  const [observerGame, setObserverGame] = useState(false);

  useEffect(() => {
    const onPop = () => setLocation({ pathname: window.location.pathname, search: window.location.search });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = (path: string) => {
    window.history.pushState(null, "", path);
    setLocation({ pathname: window.location.pathname, search: window.location.search });
  };

  const identity = readIdentity(location.search);
  const route = parseRoute(location.pathname, location.search);

  useEffect(() => {
    if (identity.user) rememberIdentity(identity.user, identity.session);
  }, [identity.user, identity.session]);

  useEffect(() => {
    if (!identity.user || route.kind === "game") return;
    let active = true;
    const tick = () => {
      fetchLibrary(identity.user as CharacterKey)
        .then(async (rows) => {
          const open = rows.filter((row) => row.status === "open");
          const mine = open.filter((row) => row.charKey === identity.user && row.join.role === "player");
          const watching = open.some((row) => row.join.role === "observer");
          const flags = await Promise.all(mine.map((row) => roomNeedsPlayer(row.deckRoomId)));
          if (!active) return;
          setAwaitingAction(flags.some(Boolean));
          setObserverGame(watching);
        })
        .catch(() => {
          if (!active) return;
          setAwaitingAction(false);
          setObserverGame(false);
        });
    };
    tick();
    const timer = window.setInterval(tick, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [identity.user, route.kind]);

  if (route.kind === "game") {
    if (!route.token) {
      return <main className="companion-login"><h1>This game link is missing its token.</h1></main>;
    }
    return (
      <Suspense fallback={<main className="companion-login"><p>Opening the game…</p></main>}>
        <DeckScreen roomId={route.roomId} role={route.role} token={route.token} />
      </Suspense>
    );
  }

  if (!identity.user) {
    return (
      <LoginView
        onChoose={(user) => {
          const session = identity.session;
          rememberIdentity(user, session);
          go(`/${identitySearch(user, session)}`);
        }}
      />
    );
  }

  if (route.kind === "library") {
    return <LibraryView user={identity.user} session={identity.session} onOpen={go} />;
  }

  const tokenClass = [
    "companion-token",
    observerGame ? "observer-game" : null,
    awaitingAction ? "awaiting-action" : null,
  ].filter(Boolean).join(" ");

  return (
    <>
      <button
        type="button"
        className={tokenClass}
        aria-label="Games"
        onClick={() => go(`/library${identitySearch(identity.user as CharacterKey, identity.session)}`)}
      >
        <span className="companion-token__bg" aria-hidden="true" />
        <span className="companion-token__indicator" aria-hidden="true" />
        <span className="companion-token__glyph" aria-hidden="true" />
      </button>
      <App />
    </>
  );
}
