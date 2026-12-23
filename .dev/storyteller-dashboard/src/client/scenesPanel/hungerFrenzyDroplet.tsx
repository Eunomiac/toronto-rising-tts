import type { ReactElement } from "react";
import { hungerFrenzyCue, showsHungryIndicator, starvingDecayNote } from "./hungerFrenzyCue";

/** Red blood droplet above the seat top-left when hunger frenzy cues apply. */
export const HungerFrenzyDroplet = ({
  hunger,
  hungerSensitivity,
  starvingDecay,
}: {
  hunger: number;
  hungerSensitivity?: boolean;
  starvingDecay?: boolean;
}): ReactElement | null => {
  const cue = hungerFrenzyCue(hunger, hungerSensitivity === true);
  if (!showsHungryIndicator(hunger, hungerSensitivity === true, starvingDecay === true)) return null;
  const digit = cue?.digit ?? Math.max(0, Math.floor(Number(hunger) || 0));
  return (
    <span
      className="lab-hunger-frenzy"
      data-tier={cue?.tier ?? 0}
      aria-label={`Hunger ${digit} frenzy cues`}
    >
      <span className="lab-hunger-frenzy__digit" aria-hidden="true">{digit}</span>
    </span>
  );
};

/** Permanent frenzy difficulty lines above Desire (same type size as Desire). */
export const HungerFrenzyLines = ({
  hunger,
  hungerSensitivity,
  starvingDecay,
}: {
  hunger: number;
  hungerSensitivity?: boolean;
  starvingDecay?: boolean;
}): ReactElement | null => {
  const cue = hungerFrenzyCue(hunger, hungerSensitivity === true);
  const decay = starvingDecayNote(hunger, starvingDecay === true);
  if (!cue && !decay) return null;
  return (
    <div
      className="lab-seat-hunger-cues"
      data-tier={cue?.tier ?? 0}
      aria-label={cue ? `Hunger ${cue.digit} frenzy cues` : `Hunger ${Math.max(0, Math.floor(Number(hunger) || 0))} cues`}
    >
      {cue?.lines.map((line) => (
        <span key={line} className="lab-seat-hunger-cues__line">• {line}</span>
      ))}
      {decay && <span className="lab-seat-hunger-cues__line lab-seat-hunger-cues__line--wrap">• {decay}</span>}
    </div>
  );
};
