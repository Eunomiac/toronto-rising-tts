import { STORYTELLER_KEY, type CharacterKey, type CompanionUser } from "./identity";

/** Left→right order matching the login hero art. */
const LOGIN_FIGURES: ReadonlyArray<{
  key: CharacterKey;
  label: string;
  src: string;
  seat: string;
}> = [
  { key: "fomorach", label: "Fomorach", src: "/assets/images/pcs/fomorach.webp", seat: "brown" },
  { key: "aishe", label: "Aishe", src: "/assets/images/pcs/aishe.webp", seat: "pink" },
  { key: "lordLucien", label: "Lord Lucien", src: "/assets/images/pcs/lucien.webp", seat: "red" },
  { key: "rashid", label: "Rashid", src: "/assets/images/pcs/rashid.webp", seat: "orange" },
  { key: "blackCaesar", label: "Black Caesar", src: "/assets/images/pcs/blackCaesar.webp", seat: "purple" },
];

export function LoginView({ onChoose }: { onChoose: (user: CompanionUser) => void }) {
  return (
    <main className="companion-login">
      <img
        className="companion-login__logo"
        src="/assets/images/toronto-rising-logo.webp"
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <h1 className="companion-login__title">Toronto Rising</h1>

      <div className="companion-login__stage" aria-label="Choose your character">
        {LOGIN_FIGURES.map((figure) => (
          <button
            key={figure.key}
            type="button"
            className={`companion-login__pick companion-login__pick--${figure.seat}`}
            aria-label={figure.label}
            onClick={() => onChoose(figure.key)}
          >
            <img
              className="companion-login__figure"
              src={figure.src}
              alt=""
              draggable={false}
            />
          </button>
        ))}
      </div>

      {/* Discreet Storyteller entry — keep visually quiet; aria-label stays clear for assistive tech. */}
      <button
        type="button"
        className="companion-login__storyteller"
        aria-label="Storyteller"
        title="Storyteller"
        onClick={() => onChoose(STORYTELLER_KEY)}
      >
        ·
      </button>
    </main>
  );
}
