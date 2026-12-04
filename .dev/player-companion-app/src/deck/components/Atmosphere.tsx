/** Full-viewport ink backdrop (particle loop removed — Style Pass 1). */
export function Atmosphere({
  showParticles = true,
}: {
  /** When false, omit the animated particle layer (Deck of Complications). */
  showParticles?: boolean;
}) {
  return (
    <div className="atmosphere" aria-hidden>
      {showParticles ? (
        <img
          className="atmosphere-particles"
          src="/assets/red-particle-loop.webp"
          alt=""
          draggable={false}
        />
      ) : null}
    </div>
  );
}
