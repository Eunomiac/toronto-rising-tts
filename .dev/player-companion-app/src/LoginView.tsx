import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { STORYTELLER_KEY, type CharacterKey, type CompanionUser } from "./identity";

gsap.registerPlugin(useGSAP);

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
    firstName: "Fomórach",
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

/** Center first, then next ring out, then outer pair — emerge from behind Lucien. */
const INTRO_WAVES: ReadonlyArray<ReadonlyArray<CharacterKey>> = [
  ["lordLucien"],
  ["aishe", "rashid"],
  ["fomorach", "blackCaesar"],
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

function waveZIndex(key: CharacterKey): number {
  if (key === "lordLucien") return 5;
  if (key === "aishe" || key === "rashid") return 4;
  return 3;
}

export function LoginView({ onChoose }: { onChoose: (user: CompanionUser) => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLImageElement>(null);
  const storytellerRef = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const stage = stageRef.current;
      const logo = logoRef.current;
      const storyteller = storytellerRef.current;
      if (!root || !stage || !logo) return;

      const reduced =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        import.meta.env.MODE === "test";

      const finishIntro = () => {
        root.classList.remove("is-introducing");
        root.classList.add("is-intro-complete");
        const picks = stage.querySelectorAll(".companion-login__pick");
        gsap.set([logo, ...picks, storyteller].filter(Boolean), {
          clearProps: "transform,opacity,visibility,filter,zIndex",
        });
        if (window.matchMedia(MOBILE_LOGIN_QUERY).matches) {
          scrollStageToCenterPick(stage);
        }
      };

      if (reduced) {
        finishIntro();
        return;
      }

      root.classList.add("is-introducing");
      root.classList.remove("is-intro-complete");

      let cancelled = false;
      let introTl: gsap.core.Timeline | null = null;

      const runIntro = () => {
        if (cancelled) return;

        if (window.matchMedia(MOBILE_LOGIN_QUERY).matches) {
          scrollStageToCenterPick(stage);
        }

        const lucien = stage.querySelector<HTMLElement>('[data-login-key="lordLucien"]');
        const picks = [...stage.querySelectorAll<HTMLElement>(".companion-login__pick")];
        if (!lucien || picks.length === 0) {
          finishIntro();
          return;
        }

        const lucienCenter = lucien.offsetLeft + lucien.offsetWidth / 2;

        gsap.set(logo, {
          autoAlpha: 0,
          scale: 0.68,
          filter: "blur(1.4rem)",
          transformOrigin: "50% 50%",
        });

        for (const pick of picks) {
          const key = pick.dataset.loginKey as CharacterKey | undefined;
          const pickCenter = pick.offsetLeft + pick.offsetWidth / 2;
          gsap.set(pick, {
            x: lucienCenter - pickCenter,
            autoAlpha: 0,
            zIndex: key ? waveZIndex(key) : 1,
          });
        }

        if (storyteller) gsap.set(storyteller, { autoAlpha: 0 });

        introTl = gsap.timeline({ onComplete: finishIntro });

        const logoOpacity = window.matchMedia(MOBILE_LOGIN_QUERY).matches ? 0.85 : 0.92;
        introTl.to(
          logo,
          {
            autoAlpha: logoOpacity,
            scale: 1,
            filter: "blur(0px)",
            duration: 2.05,
            ease: "power2.out",
          },
          0.2,
        );

        // ~1s after logo settle, then tight overlapping rings.
        const waveStarts = [3.3, 3.58, 3.86];
        INTRO_WAVES.forEach((keys, waveIndex) => {
          const els = keys
            .map((key) => stage.querySelector<HTMLElement>(`[data-login-key="${key}"]`))
            .filter((el): el is HTMLElement => Boolean(el));
          if (els.length === 0) return;
          const at = waveStarts[waveIndex] ?? 1;
          // Ease-out only: full speed as they appear, then settle into place.
          introTl!.to(els, { x: 0, duration: 1.95, ease: "power2.out" }, at);
          introTl!.to(els, { autoAlpha: 1, duration: 1.95, ease: "power2.out" }, at);
        });

        if (storyteller) {
          introTl.to(storyteller, { autoAlpha: 1, duration: 0.55, ease: "power1.out" }, ">-0.25");
        }
      };

      const images = [logo, ...stage.querySelectorAll<HTMLImageElement>("img")];
      const pending = images.filter((image) => !image.complete);

      if (pending.length === 0) {
        runIntro();
      } else {
        let remaining = pending.length;
        const onSettled = () => {
          remaining -= 1;
          if (remaining <= 0) runIntro();
        };
        for (const image of pending) {
          image.addEventListener("load", onSettled, { once: true });
          image.addEventListener("error", onSettled, { once: true });
        }
      }

      return () => {
        cancelled = true;
        introTl?.kill();
      };
    },
    { scope: rootRef },
  );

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

    // Intro owns the first center; this keeps pan/resize in sync afterward.
    if (rootRef.current?.classList.contains("is-intro-complete")) {
      centerDefault();
    }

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
    <main ref={rootRef} className="companion-login">
      <div className="companion-login__logo-wrap" aria-hidden="true">
        <img
          ref={logoRef}
          className="companion-login__logo"
          src="/assets/images/toronto-rising-logo.webp"
          alt=""
          draggable={false}
        />
      </div>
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
            data-login-key={figure.key}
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
        ref={storytellerRef}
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
