import { readIdentity } from "../identity";
import { hubHref } from "../sessions";
import type { ClientRole } from "./engine/types";
import { GameView } from "./components/GameView";
import "./styles/main.scss";

export function DeckScreen({
  roomId,
  role,
  token,
}: {
  roomId: string;
  role: ClientRole;
  token: string;
}) {
  const identity = readIdentity(window.location.search);

  const go = (path: string) => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const backToDashboard = () => {
    if (identity.user) {
      go(hubHref(identity.user));
      return;
    }
    go("/");
  };

  return (
    <>
      <button
        type="button"
        className="companion-back companion-back--deck-close"
        aria-label="Close and return to Project Dashboard"
        onClick={backToDashboard}
      >
        X
      </button>
      <GameView roomId={roomId} role={role} token={token} />
    </>
  );
}
