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
      <span className="lab-hunger-frenzy__tip" role="tooltip">
        {cue.lines.map((line) => (
          <span key={line} className="lab-hunger-frenzy__line">• {line}</span>
        ))}
      </span>
    </span>
  );
};
