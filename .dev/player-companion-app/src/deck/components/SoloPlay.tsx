import { useEffect, useMemo, useState } from "react";
import catalogJson from "../../../public/data/catalog.json";
import {
  confirmEnd,
  createGame,
  maybeAutoEnd,
  publicView,
  reveal,
  type PublicGameView,
} from "../engine/game";
import type { CatalogCard, ClientRole, GameState } from "../engine/types";
import type { GameIntent } from "../protocol";
import { playSfx, unlockAudio } from "../audio/sfx";
import { Board, isCardSelection } from "./Board";
import { FloatingHud } from "./FloatingHud";
import { PromptModal } from "./PromptModal";
import { answerPlayerPrompt } from "../engine/effects";

const catalog = (catalogJson as { cards: CatalogCard[] }).cards;

function newSolo(margin: number): GameState {
  return createGame(
    {
      color: "Red",
      rollId: "solo",
      rollType: "launch",
      playerLabel: "Solo Test",
      margin,
    },
    catalog,
  );
}

export function SoloPlay() {
  const [role, setRole] = useState<ClientRole>("player");
  const [margin, setMarginUi] = useState(-3);
  const [game, setGame] = useState<GameState | null>(null);

  useEffect(() => {
    setGame(newSolo(margin));
    void unlockAudio().then(() => playSfx("deal"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const view: PublicGameView | null = useMemo(
    () => (game ? publicView(game) : null),
    [game],
  );

  function apply(intent: GameIntent) {
    setGame((prev) => {
      if (!prev) return prev;
      const g = structuredClone(prev) as GameState;
      switch (intent.op) {
        case "flip": {
          reveal(g, intent.cardId, catalog);
          maybeAutoEnd(g);
          break;
        }
        case "stop":
        case "confirmEnd":
          confirmEnd(g);
          break;
        case "answer":
          answerPlayerPrompt(g, intent.text);
          break;
        default:
          break;
      }
      return g;
    });
  }

  if (!view || !game) {
    return (
      <div className="page loading">
        <p>Dealing…</p>
      </div>
    );
  }

  const prompt = role === "player" ? view.prompt : null;
  const onBoard = isCardSelection(view);
  const choiceIds = onBoard ? prompt?.options.map((option) => option.id) : undefined;
  return (
    <div className={`page game immersive solo role-${role}`}>
      {/* Solo practice only — hidden from real player sessions */}
      <div className="solo-dev-tools">
        <label>
          Act as
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ClientRole)}
          >
            <option value="player">Player</option>
            <option value="storyteller">Storyteller (watch)</option>
          </select>
        </label>
        <label>
          Margin
          <input
            type="number"
            value={margin}
            onChange={(e) => setMarginUi(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            void unlockAudio().then(() => playSfx("deal"));
            setGame(newSolo(margin));
          }}
        >
          Redeal
        </button>
      </div>

      <FloatingHud role={role} view={view} onIntent={apply} />
      {!onBoard && prompt && !view.ended && (
        <PromptModal prompt={prompt} connected onAnswer={(text) => apply({ op: "answer", text })} />
      )}
      <Board
        view={view}
        role={role}
        choiceIds={choiceIds}
        onChoose={(text) => apply({ op: "answer", text })}
        onFlip={(cardId) => {
          void unlockAudio().then(() => {
            playSfx("burn");
            apply({ op: "flip", cardId });
          });
        }}
      />
    </div>
  );
}
