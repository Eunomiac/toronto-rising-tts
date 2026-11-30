import { lazy, Suspense, useEffect, useState } from "react";
import { App } from "./App";
import { ChronicleInspector } from "./ChronicleInspector";
import {
  identitySearch,
  isStoryteller,
  readIdentity,
  rememberIdentity,
  type CompanionUser,
} from "./identity";
import { LoginView } from "./LoginView";
import { LibraryView } from "./LibraryView";
import { ProjectLaunchView } from "./ProjectLaunchView";
import {
  fetchLibrary,
  libraryRowNeedsPlayerAction,
  roomNeedsPlayer,
  type LibrarySession,
} from "./sessions";
import { Atmosphere } from "./deck/components/Atmosphere";
import type { ClientRole } from "./deck/engine/types";
import "./companion.css";

const DeckScreen = lazy(() => import("./deck/DeckScreen").then((mod) => ({ default: mod.DeckScreen })));

type Route =
  | { kind: "map" }
  | { kind: "library" }
  | { kind: "chronicle" }
  | { kind: "project"; sessionId: string; role: string; token: string }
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
  const project = pathname.match(/^\/project\/([^/]+)\/?$/);
  if (project?.[1]) {
    const params = new URLSearchParams(search);
    return {
      kind: "project",
      sessionId: decodeURIComponent(project[1]),
      role: params.get("role") || "player",
      token: params.get("token") || "",
    };
  }
  if (pathname === "/library") return { kind: "library" };
  if (pathname === "/chronicle") return { kind: "chronicle" };
  return { kind: "map" };
}

async function rowNeedsPlayer(row: LibrarySession): Promise<boolean> {
  if (!libraryRowNeedsPlayerAction(row)) return false;
  if (row.kind === "project-launch") return true;
  if (!row.deckRoomId) return false;
  return roomNeedsPlayer(row.deckRoomId);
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
    if (!identity.user || route.kind === "game" || route.kind === "project") return;
    let active = true;
    const user = identity.user as CompanionUser;
    const tick = () => {
      fetchLibrary(user)
        .then(async (rows) => {
          const open = rows.filter((row) => row.status === "open");
          if (isStoryteller(user)) {
            if (!active) return;
            const flags = await Promise.all(open.map((row) => rowNeedsPlayer(row)));
            if (!active) return;
            setAwaitingAction(flags.some(Boolean));
            setObserverGame(false);
            return;
          }
          const mine = open.filter((row) => row.charKey === user && row.join.role === "player");
          const watching = open.some((row) => row.join.role === "observer");
          const flags = await Promise.all(mine.map((row) => rowNeedsPlayer(row)));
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
      return (
        <>
          <Atmosphere />
          <main className="companion-login"><h1>This game link is missing its token.</h1></main>
        </>
      );
    }
    return (
      <>
        <Atmosphere />
        <Suspense fallback={<main className="companion-login"><p>Opening the game…</p></main>}>
          <DeckScreen roomId={route.roomId} role={route.role} token={route.token} />
        </Suspense>
      </>
    );
  }

  if (!identity.user && route.kind !== "project") {
    return (
      <>
        <Atmosphere />
        <LoginView
          onChoose={(user) => {
            const session = identity.session;
            rememberIdentity(user, session);
            go(`/${identitySearch(user, session)}`);
          }}
        />
      </>
    );
  }

  if (route.kind === "project") {
    if (!route.token) {
      return (
        <>
          <Atmosphere />
          <main className="companion-login"><h1>This project link is missing its token.</h1></main>
        </>
      );
    }
    const companionUser = (identity.user ?? (route.role === "storyteller" ? "storyteller" : "aishe")) as CompanionUser;
    return (
      <>
        <Atmosphere />
        <ProjectLaunchView
          sessionId={route.sessionId}
          role={route.role}
          token={route.token}
          user={companionUser}
          sessionCode={identity.session}
          onOpen={go}
        />
      </>
    );
  }

  const companionUser = identity.user as CompanionUser;

  if (route.kind === "chronicle") {
    if (!isStoryteller(companionUser)) {
      return (
        <>
          <Atmosphere />
          <main className="companion-library">
            <p>Only the Storyteller can open the chronicle snapshot inspector.</p>
            <button type="button" onClick={() => go(`/library${identitySearch(companionUser, identity.session)}`)}>
              Games
            </button>
          </main>
        </>
      );
    }
    return (
      <>
        <Atmosphere />
        <ChronicleInspector user={companionUser} session={identity.session} onOpen={go} />
      </>
    );
  }

  if (route.kind === "library") {
    return (
      <>
        <Atmosphere />
        <LibraryView user={companionUser} session={identity.session} onOpen={go} />
      </>
    );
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
        onClick={() => go(`/library${identitySearch(companionUser, identity.session)}`)}
      >
        {/* Real SVG layers (not CSS masks) so drop-shadow can follow the wing silhouette. */}
        <svg className="companion-token__indicator" viewBox="0 0 129 129" aria-hidden="true">
          <path d="M38,64.5l-16.3101,29.09L0,64.5l21.6899-29.09,16.3101,29.09ZM107.3101,35.41l-16.3101,29.09,16.3101,29.09,21.6899-29.09-21.6899-29.09Z" />
        </svg>
        <svg className="companion-token__bg" viewBox="0 0 129 129" aria-hidden="true">
          <polygon points="118 118 11 118 41 64.5 11 11 118 11 88 64.5 118 118" />
        </svg>
        <svg className="companion-token__glyph" viewBox="0 0 129 129" aria-hidden="true">
          <path d="M93.9999,11.1491l-9.4623,14.489.0504.4723c6.0994,7.7829,7.1399,18.9671,2.5221,27.7289-.9334,1.771-3.7682,5.9655-5.5126,6.7906-2.9413,1.3913-6.0117-1.8427-4.2364-4.8288.7813-1.3142,2.2156-2.5176,3.1179-3.9973,8.5114-13.958-3.3373-31.263-19.4152-28.3065-14.5896,2.6829-20.1613,20.1267-10.354,31.1579,7.1954,8.0934,16.0681,15.3938,23.4325,23.4129,4.8573,5.2893,6.0008,10.7463,2.4364,17.2749-.0915.1677.0108.3614-.2912.2909-.2299-.1321-.1771-.3232-.2266-.5153-.6684-2.5979-.48-5.2864-2.4565-7.623-8.675-9.7717-18.4475-18.6258-27.5624-28.0249-7.6262-8.0611-9.1491-20.5079-3.6553-30.1913.3066-.5405,2.2369-3.2497,2.2165-3.5065l-9.3138-14.2478-.1403-.5253,58.8509.1491ZM94,118l-9.4649-14.6329c-.0683-.4253,2.041-3.3367,2.4266-4.0402,5.4557-9.9521,3.3315-21.7355-4.1519-29.9466-8.1149-8.9043-17.6291-17.0189-25.8657-25.8676-1.0625-1.4393-2.2206-2.8371-2.8927-4.5189-.7363-1.8425-.8863-3.6837-1.1164-5.6301l-.4522.2506c-3.1913,5.9701-2.6565,11.6256,1.7847,16.725,7.1957,8.2623,16.4793,15.6666,23.8746,23.8565,13.6391,15.1044-1.8302,37.6068-20.7116,30.3439-11.3809-4.3777-15.1361-18.9765-7.9035-28.7102.8881-1.1952,2.4934-2.2725,2.6693-3.8526.2649-2.3798-1.8271-4.4272-4.1869-3.7408-1.9518.5676-4.2929,4.0575-5.3264,5.7898-5.4797,9.1851-4.5352,20.789,1.9279,29.2021l-9.6108,14.7721h59Z" />
        </svg>
      </button>
      <App />
    </>
  );
}
