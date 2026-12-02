import { useEffect, useRef } from "react";
import { STORYTELLER_KEY, type CharacterKey, type CompanionUser } from "./identity";

/** Left→right order matching the login hero art. */
const LOGIN_FIGURES: ReadonlyArray<{
  key: CharacterKey;
  label: string;
  src: string;
  seat: string;
  title: string;
  firstName: string;
  surName: string;
}> = [
  {
    key: "fomorach",
    label: "Fomorach",
    src: "/assets/images/pcs/fomorach.webp",
    seat: "brown",
    title: "Primogen",
    // Unaccented on login — Penumbra Flare’s Ó metrics shove the line off-center.
    firstName: "Fomorach",
    surName: "",
  },
  {
    key: "aishe",
    label: "Aishe",
    src: "/assets/images/pcs/aishe.webp",
    seat: "pink",
    title: "Primogen",
    firstName: "Aishe",
    surName: "Tache",
  },
  {
    key: "lordLucien",
    label: "Lord Lucien",
    src: "/assets/images/pcs/lucien.webp",
    seat: "red",
    title: "Lord",
    firstName: "Lucien",
    surName: "St. Clair",
  },
  {
    key: "rashid",
    label: "Rashid",
    src: "/assets/images/pcs/rashid.webp",
    seat: "orange",
    title: "Seneschal",
    firstName: "Rashid",
    surName: "Abdulrahman",
  },
  {
    key: "blackCaesar",
    label: "Black Caesar",
    src: "/assets/images/pcs/blackCaesar.webp",
    seat: "purple",
    title: "Sheriff",
    firstName: "Black",
    surName: "Caesar",
  },
];

const MOBILE_LOGIN_QUERY = "(max-width: 64rem)";

function closestPickToStageCenter(stage: HTMLElement): HTMLElement | null {
  const picks = [...stage.querySelectorAll<HTMLElement>(".companion-login__pick")];
  if (picks.length === 0) return null;
  const mid = stage.scrollLeft + stage.clientWidth / 2;
  let best: HTMLElement | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const pick of picks) {
    const center = pick.offsetLeft + pick.offsetWidth / 2;
    const distance = Math.abs(center - mid);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = pick;
    }
  }
  return best;
}

function setEmphasizedPick(stage: HTMLElement, active: HTMLElement | null) {
  for (const pick of stage.querySelectorAll<HTMLElement>(".companion-login__pick")) {
    pick.classList.toggle("is-emphasized", pick === active);
  }
}

/** Center the middle cutout in the stage (mobile pan default). */
function scrollStageToCenterPick(stage: HTMLElement) {
  const picks = [...stage.querySelectorAll<HTMLElement>(".companion-login__pick")];
  if (picks.length === 0) return;
  const target = picks[Math.floor(picks.length / 2)];
  if (!target) return;
  const left = target.offsetLeft + target.offsetWidth / 2 - stage.clientWidth / 2;
  stage.scrollLeft = Math.max(0, left);
  setEmphasizedPick(stage, target);
}

export function LoginView({ onChoose }: { onChoose: (user: CompanionUser) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const media = window.matchMedia(MOBILE_LOGIN_QUERY);
    let frame = 0;

    const sync = () => {
      frame = 0;
      if (!media.matches) {
        setEmphasizedPick(stage, null);
        return;
      }
      setEmphasizedPick(stage, closestPickToStageCenter(stage));
    };

    const requestSync = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(sync);
    };

    const centerDefault = () => {
      if (!media.matches) {
        setEmphasizedPick(stage, null);
        return;
      }
      scrollStageToCenterPick(stage);
    };

    centerDefault();

    const images = [...stage.querySelectorAll("img")];
    for (const image of images) {
      if (image.complete) continue;
      image.addEventListener("load", centerDefault, { once: true });
    }

    stage.addEventListener("scroll", requestSync, { passive: true });
    media.addEventListener("change", centerDefault);
    window.addEventListener("resize", requestSync);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      stage.removeEventListener("scroll", requestSync);
      media.removeEventListener("change", centerDefault);
      window.removeEventListener("resize", requestSync);
      for (const image of images) {
        image.removeEventListener("load", centerDefault);
      }
    };
  }, []);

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

      <div
        ref={stageRef}
        className="companion-login__stage"
        aria-label="Choose your character"
      >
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
            <div className="companion-login-button-label-container">
              <span className="companion-login-button-label-top">Login</span>
              <span className="companion-login-button-label-small">as</span>
              <span className="companion-login-button-label-title">{figure.title}</span>
              <span className="companion-login-button-label-firstName">{figure.firstName}</span>
              {figure.surName ? (
                <span className="companion-login-button-label-surName">{figure.surName}</span>
              ) : null}
            </div>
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
