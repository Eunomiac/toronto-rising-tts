import { useEffect, useState } from "react";
import {
  eligibleDomainClaims,
  emptyChronicleView,
  fetchChronicleSnapshot,
  type ChronicleSnapshot,
} from "./chronicleSnapshot";
import { identitySearch, type CompanionUser } from "./identity";

export function ChronicleInspector({
  user,
  session,
  onOpen,
}: {
  user: CompanionUser;
  session: string | null;
  onOpen: (path: string) => void;
}) {
  const [doc, setDoc] = useState<ChronicleSnapshot | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setDoc(null);
      return;
    }
    let active = true;
    fetchChronicleSnapshot(session)
      .then((snapshot) => {
        if (active) setDoc(snapshot);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load chronicle snapshot.");
          setDoc(null);
        }
      });
    return () => {
      active = false;
    };
  }, [session]);

  const empty = emptyChronicleView();

  return (
    <main className="companion-library companion-inspector">
      <button type="button" className="companion-back" onClick={() => onOpen(`/projects${identitySearch(user, session)}`)}>
        Project Dashboard
      </button>
      <h1>Chronicle snapshot</h1>
      <p className="companion-muted">
        Storyteller-only view of the last Dashboard push (U7a). Session code: {session || "(none)"}
      </p>
      {error && <p>{error}</p>}
      {doc === undefined && <p>Loading…</p>}
      {doc === null && (
        <p>No chronicle snapshot yet (GET 404). Open the Dashboard with companion env set so it can push after PC/projects snapshots exist.</p>
      )}
      {doc && (
        <>
          <section>
            <h2>Meta</h2>
            <ul>
              <li>Source: {doc.source}</li>
              <li>Updated: {doc.updatedAt}</li>
              <li>
                Present day:{" "}
                {doc.presentDay
                  ? `${doc.presentDay.year}-${doc.presentDay.month}-${doc.presentDay.day}`
                  : "(blank)"}
              </li>
            </ul>
          </section>
          <section>
            <h2>Sources</h2>
            <ul>
              {doc.sources.map((source) => (
                <li key={source.key}>
                  {source.label} ({source.key}
                  {source.color ? `, ${source.color}` : ""})
                </li>
              ))}
              {doc.sources.length === 0 && <li>(empty — same as {String(empty.sources.length)} defaults)</li>}
            </ul>
          </section>
          <section>
            <h2>PCs</h2>
            {Object.entries(doc.pcs).map(([key, pc]) => (
              <details key={key} open>
                <summary>{key} · {pc.clan || "(no clan)"}</summary>
                <p>Skills: {Object.entries(pc.skills).map(([s, n]) => `${s} ${n}`).join(", ") || "(none)"}</p>
                <p>Convictions: {pc.convictions.join("; ") || "(none)"}</p>
                <p>
                  Domain (eligible):{" "}
                  {eligibleDomainClaims(pc.domainControl).map((c) => `${c.district}/${c.tier}`).join(", ")
                    || "(none)"}
                </p>
                <p>
                  Domain (suspended):{" "}
                  {pc.domainControl.filter((c) => c.isSuspended).map((c) => c.district).join(", ") || "(none)"}
                </p>
                <p>Touchstones: {pc.touchstones.map((t) => t.name).join(", ") || "(none)"}</p>
                <p>Disciplines: {pc.disciplines.map((d) => `${d.key} ${d.base}`).join(", ") || "(none)"}</p>
              </details>
            ))}
          </section>
          <section>
            <h2>Coterie domain</h2>
            <ul>
              {doc.coterie.domainControl.map((claim) => (
                <li key={claim.district}>
                  {claim.district} · {claim.tier}
                  {claim.isSuspended ? " · suspended (not Deck-eligible)" : ""}
                </li>
              ))}
              {doc.coterie.domainControl.length === 0 && <li>(none)</li>}
            </ul>
          </section>
          <section>
            <h2>Projects</h2>
            <ul>
              {doc.projects.map((project) => (
                <li key={project.id}>
                  {project.owner}: {project.goal} · {project.phase}
                </li>
              ))}
              {doc.projects.length === 0 && <li>(none)</li>}
            </ul>
          </section>
          <section>
            <h2>Chronicle tenets</h2>
            <ul>
              {Object.entries(doc.chronicleTenets).map(([id, tenet]) => (
                <li key={id}>
                  <strong>{tenet.title}</strong>
                  <pre className="companion-tenet">{tenet.description.slice(0, 280)}{tenet.description.length > 280 ? "…" : ""}</pre>
                </li>
              ))}
              {Object.keys(doc.chronicleTenets).length === 0 && <li>(none)</li>}
            </ul>
          </section>
          <section>
            <h2>Compulsions</h2>
            <p>Names: {doc.compulsions.names.join(", ") || "(none)"}</p>
            <p>
              Clans:{" "}
              {Object.entries(doc.compulsions.clans).map(([clan, name]) => `${clan}→${name}`).join(", ")
                || "(none)"}
            </p>
          </section>
        </>
      )}
    </main>
  );
}
