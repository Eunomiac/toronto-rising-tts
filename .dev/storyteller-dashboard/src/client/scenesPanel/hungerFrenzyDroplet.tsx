import type { ReactElement } from "react";
import { hungerFrenzyCue } from "./hungerFrenzyCue";

/** Red blood droplet above the seat top-left when hunger frenzy cues apply. */
export const HungerFrenzyDroplet = ({
  hunger,
  hungerSensitivity,
}: {
  hunger: number;
  hungerSensitivity?: boolean;
}): ReactElement | null => {
  const cue = hungerFrenzyCue(hunger, hungerSensitivity === true);
  if (!cue) return null;
  return (
    <span
      className="lab-hunger-frenzy"
      data-tier={cue.tier}
      aria-label={`Hunger ${cue.digit} frenzy cues`}
    >
      <span className="lab-hunger-frenzy__digit" aria-hidden="true">{cue.digit}</span>
    </span>
  );
};

/** Permanent frenzy difficulty lines above Desire (same type size as Desire). */
export const HungerFrenzyLines = ({
  hunger,
  hungerSensitivity,
}: {
  hunger: number;
  hungerSensitivity?: boolean;
}): ReactElement | null => {
  const cue = hungerFrenzyCue(hunger, hungerSensitivity === true);
  if (!cue) return null;
  return (
    <div className="lab-seat-hunger-cues" data-tier={cue.tier} aria-label={`Hunger ${cue.digit} frenzy cues`}>
      {cue.lines.map((line) => (
        <span key={line} className="lab-seat-hunger-cues__line">• {line}</span>
      ))}
    </div>
  );
};
