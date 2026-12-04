import { useState, type ReactElement, type ReactNode } from "react";
import { AdvantageModal } from "./AdvantageModal.js";
import { DotLine } from "./DotLine.js";
import { sheetArtUrl } from "./layout.js";
import { Masonry } from "./Masonry.js";
import type { PageContext } from "./pages.js";
import { revealOverflowProps } from "./revealOverflow.js";
import {
  ADVANTAGE_LABELS,
  advantageStakeKey,
  advantageTitle,
  isStatusEntry,
  parseAdvantages,
  advantageStatMod,
  statusDotSlots,
  traitDotSlots,
  type AdvantageCategory,
  type AdvantageEntry
} from "./sheetData.js";
import { termProps } from "../termImages/store.js";
import { CourtAdvantages } from "./CourtAdvantages.js";

type Popup = { readonly entry?: AdvantageEntry; readonly type: AdvantageCategory };

const stakeFor = (ctx: PageContext, entry: AdvantageEntry): number =>
  ctx.seat.projectStakes[advantageStakeKey(entry.name, entry.focus)] ?? 0;

const AdvantageBox = ({
  entry,
  ctx,
  onEdit
}: {
  readonly entry: AdvantageEntry;
  readonly ctx: PageContext;
  readonly onEdit: (entry: AdvantageEntry) => void;
}): ReactElement => {
  const staked = stakeFor(ctx, entry);
  const mod = advantageStatMod(ctx.seat.advantageChanges, entry.name, entry.focus, entry.base, entry.temp);
  const painted = { ...entry, temp: entry.temp + mod.temp, disabled: entry.disabled + mod.disabled };
  return (
    <div className={`pc-adv-box ${entry.category}`}>
      <header className="pc-adv-title">
        <button
          type="button"
          className="pc-adv-name"
          title="Edit"
          onClick={() => onEdit(entry)}
          {...termProps(ADVANTAGE_LABELS[entry.category], entry.name, advantageTitle(entry))}
          {...revealOverflowProps}
        >
          <span className="pc-reveal-text">{advantageTitle(entry)}</span>
        </button>
        <button
          type="button"
          className="pc-adv-dots"
          title={staked > 0 ? `Adjust dots (${staked} staked on projects)` : "Adjust dots"}
          onClick={(event) => ctx.onRing(event, { kind: "advantage", type: entry.category, index: entry.index, name: entry.name })}
        >
          <DotLine slots={traitDotSlots(painted, staked)} />
        </button>
      </header>
      <div className="pc-adv-content">
        {entry.portrait ? <img className="pc-rel-portrait-img" src={sheetArtUrl(entry.portrait)} alt="" /> : null}
        <div>
          {entry.description.length > 0 ? (
            <p className="pc-adv-flavor">{entry.description.join("\n")}</p>
          ) : null}
          {entry.rules.length > 0 ? <p className="pc-adv-rules">{entry.rules.join("\n")}</p> : null}
        </div>
      </div>
    </div>
  );
};

/** Sections without an image divider get a text header in the Backgrounds style. */
const SECTION_DIVIDER: Partial<Record<AdvantageCategory, string>> = {
  merits: "divider_merits"
};

const AdvantageSection = ({
  category,
  entries,
  ctx,
  onPopup,
  lead
}: {
  readonly category: AdvantageCategory;
  readonly entries: readonly AdvantageEntry[];
  readonly ctx: PageContext;
  readonly onPopup: (popup: Popup) => void;
  readonly lead?: ReactNode;
}): ReactElement => {
  const shown = entries.filter((entry) => entry.sheetDisplay);
  const hidden = entries.filter((entry) => !entry.sheetDisplay && !isStatusEntry(entry));
  const divider = SECTION_DIVIDER[category];
  const label = ADVANTAGE_LABELS[category];
  const edit = (entry: AdvantageEntry): void => onPopup({ entry, type: category });
  return (
    <section className={`pc-adv-section ${category}`} aria-label={`${label}s`}>
      <div className="pc-divider">
        {divider
          ? <img src={sheetArtUrl(divider)} alt={`${label}s`} />
          : <h3 className="pc-section-title">{label}s</h3>}
        <button type="button" className="pc-add-text" onClick={() => onPopup({ type: category })}>
          + {label}
        </button>
      </div>
      {lead}
      <Masonry
        columns={3}
        columnGap={2}
        rowGap={2}
        items={shown.map((entry) => ({
          key: `${entry.index}-${entry.name}`,
          node: <AdvantageBox entry={entry} ctx={ctx} onEdit={edit} />
        }))}
      />
      {hidden.length > 0 ? (
        <p className="pc-adv-hidden">
          Not printed:{" "}
          {hidden.map((entry) => (
            <button key={`${entry.index}-${entry.name}`} type="button" className="pc-adv-chip" onClick={() => edit(entry)}>
              {advantageTitle(entry)}
            </button>
          ))}
        </p>
      ) : null}
    </section>
  );
};

const StatusStrip = ({
  backgrounds,
  ctx,
  onPopup
}: {
  readonly backgrounds: readonly AdvantageEntry[];
  readonly ctx: PageContext;
  readonly onPopup: (popup: Popup) => void;
}): ReactElement => {
  const statuses = backgrounds.filter(isStatusEntry);
  const camarilla = statuses.find((entry) => entry.focus === "Camarilla");
  const clan = statuses.find((entry) => entry.focus !== "Camarilla");
  const cell = (label: string, entry: AdvantageEntry | undefined): ReactElement => {
    const mod = entry
      ? advantageStatMod(ctx.seat.advantageChanges, entry.name, entry.focus, entry.base, entry.temp)
      : { temp: 0, disabled: 0 };
    const painted = entry ? { ...entry, temp: entry.temp + mod.temp, disabled: entry.disabled + mod.disabled } : undefined;
    return (
    <div className="pc-status-cell">
      <button
        type="button"
        className="pc-status-label"
        disabled={!entry}
        title={entry ? `Edit ${label}` : `No ${label}: add a Background named Status with "Show on sheet" off`}
        onClick={() => entry && onPopup({ entry, type: "backgrounds" })}
      >
        {label}
      </button>
      {painted ? (
        <button
          type="button"
          className="pc-status-dots"
          title="Adjust dots"
          onClick={(event) => ctx.onRing(event, { kind: "advantage", type: "backgrounds", index: painted.index, name: painted.name })}
        >
          <DotLine slots={statusDotSlots(painted, stakeFor(ctx, painted))} />
        </button>
      ) : <span className="pc-status-none">—</span>}
    </div>
    );
  };
  return (
    <div className="pc-status-strip">
      {cell("Camarilla Status", camarilla)}
      {cell(clan?.focus ? `${clan.focus} Status` : "Clan Status", clan)}
    </div>
  );
};

export const PageThree = ({ ctx }: { readonly ctx: PageContext }): ReactElement => {
  const [popup, setPopup] = useState<Popup | null>(null);
  const [court, setCourt] = useState(false);
  const backgrounds = parseAdvantages(ctx.seat.playerData, "backgrounds");
  const merits = parseAdvantages(ctx.seat.playerData, "merits");
  const flaws = parseAdvantages(ctx.seat.playerData, "flaws");
  return (
    <article className={`pc-page pc-sheet-page pc-page-three ${ctx.side}`}>
      <div className="pc-divider-actions">
        <button type="button" className={`pc-add-text${!court ? " active" : ""}`} onClick={() => setCourt(false)}>Character Advantages</button>
        <button type="button" className={`pc-add-text${court ? " active" : ""}`} onClick={() => setCourt(true)}>The Court</button>
      </div>
      {court ? <CourtAdvantages ctx={ctx} /> : <>
        <div className="pc-sheet-scroll">
          <AdvantageSection
            category="backgrounds"
            entries={backgrounds}
            ctx={ctx}
            onPopup={setPopup}
            lead={<StatusStrip backgrounds={backgrounds} ctx={ctx} onPopup={setPopup} />}
          />
          <AdvantageSection category="merits" entries={merits} ctx={ctx} onPopup={setPopup} />
          <AdvantageSection category="flaws" entries={flaws} ctx={ctx} onPopup={setPopup} />
        </div>
        {popup ? (
          <AdvantageModal
            color={ctx.seat.color}
            portraitOptions={ctx.seat.portraitOptions ?? []}
            defaultType={popup.type}
            {...(popup.entry ? { entry: popup.entry } : {})}
            send={ctx.applyNow}
            onClose={() => setPopup(null)}
          />
        ) : null}
      </>}
    </article>
  );
};
