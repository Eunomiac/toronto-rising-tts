# Character Sheet Modifications

## Agent Routing

Read this when:
- changing character sheet object scripts, page XML, decals, or page-turn behavior
- updating Blood Potency decal handling or relationship pages
- debugging sheet refresh after stats or condition changes

Source of truth:
- `objects/`
- `ui/ui_csheet*.ttslua`
- `ui/.templates/csheet/`
- `lib/blood_potency_decals.ttslua`
- `core/character_sheets.ttslua`
- `.tools/custom-ui-assets/`

Verification:
- `npm run build`
- `npm run tts-objects:fix-stubs`
- relevant character-sheet TTS smoke after Save & Play

Status: current sheet implementation reference; verify object-script and XML ids against source.

## General/Quick Changes

* Each page has a full-height transparent **inner-edge** button (`id="pageInner"`), similar to outer page-turn buttons. Odd pages use `page_inner_right` (spine on the right); even pages use `page_inner_left`.
* Clicking `pageInner` calls `GlobalSetSheetCamera` → `M.setCamera(clicker, "sheet" .. ownerSeat)` (e.g. Brown viewing Red's sheet → `sheetRed`).
* A second left-click on the same seat's inner edge within about half a second uses that sheet camera with look-at `position.y` set to `-3`. Distance stays 14. One physical click can hit both the odd page's right edge and the even page's left edge, so a second call in the first twentieth of a second is ignored. Right-click is still that seat's roll camera. _(TOR-823)_

## Blood Potency Decals

Blood Potency corresponds to several derived statistics and bonuses, as defined in `C.BloodPotency`.

### Workshop layout (static slot names)

Each derived stat is one **AttachedDecal** on the listed page. The decal **`name` is the stat key** and does not change at runtime:

| Stat key (`AttachedDecal.name`) | CSHEET Page |
| :-- | :-- |
| `bloodSurge` | `CSHEET_PAGE_1_<COLOR>` |
| `mending` | `CSHEET_PAGE_1_<COLOR>` |
| `baneSeverity` | `CSHEET_PAGE_2_<COLOR>` |
| `discBonus` | `CSHEET_PAGE_2_<COLOR>` |
| `discReroll` | `CSHEET_PAGE_2_<COLOR>` |

Slot lists: `C.BloodPotencyDecalSlots.page1` / `.page2`.

**Manual/decorative decals** on the same page may use any other static `AttachedDecal.name` (e.g. `plus2`). Reconcile preserves their workshop **url** and transforms; only BP slot names get URL swaps from derived stats. The same manual name may appear on multiple decals (different positions). Do not reuse BP slot keys for manual art.

### Image variants (URL catalog)

At reconcile time, only the decal **`url`** changes. The image variant key is `"<statKey><value>"` (e.g. `"bloodSurge3"`), looked up in `BPC.BloodPotencyDecalUrls` (`lib/blood_potency_constants.ttslua`). The art is `assets/CSheets/Blood Potency/bloodPotency_<variant>.png`; `npm run cloud-asset-sync` writes `lib/cloud_blood_potency.ttslua` (job `bloodPotencyDecals`) and registers the same files on the Page 1 / Page 2 objects' `CustomUIAssets` (jobs `bloodPotencyPage1`, `bloodPotencyPage2`). To change an image, replace the file and run `npm run build:full` with TTS closed.

### Reconcile pipeline

On load and whenever `CharacterSheets.refreshCharacterSheetsForColor` runs, `ui/ui_csheet.ttslua` → `applyBloodPotencyDecals` (pages 1–2 only) calls **`self.getDecals`**, builds the payload with **`lib/blood_potency_decals.ttslua`**, and calls **`self.setDecals`** in the **same object script VM** (TTS rejects decal tables built or returned via `Global.call`). Variant URLs are registered on that object’s **`CustomUIAssets`** by the `bloodPotencyPage1` / `bloodPotencyPage2` sync jobs. Missing BP slots or invalid BP variant URLs **error loudly** — no legacy name shims. Extra manual decals pass through unchanged.

Effective Blood Potency for decals matches sheet dots: `stats.bloodPotency.base + stats.bloodPotency.temp + resolvedStatChanges.bloodPotency` (via `GlobalGetResolvedStatChangesForPlayer` — location mechanics such as `StatMod:bloodPotency:1` apply through `statChanges`, not persisted `temp`). Decals live on **pages 1–2 only**; refreshing page 3 alone does not update them — use `CharacterSheets.refreshCharacterSheetsForColor` or reload pages 1/2. After location reconcile with `{ skipPresentation = true }`, callers must run `CharacterSheets.refreshAllCharacterSheets()` (via `StorytellerScenesPanel` helpers) so page 1 dots and BP decals catch resolved condition statChanges — `Sync.full` alone does not refresh sheets.

### Dynamic page XML (pages 2–6)

Pages with PCS-driven layout use a **separate object entry** so template builders are not bundled on every sheet (except page 6, which is build-baked Include XML):

| Page | Object stub | Builder / bake | Status |
| :-- | :-- | :-- | :-- |
| 2 | `require("ui.ui_csheet_page2")` | `lib/csheet_page2_xml.ttslua` + `ui/.templates/csheet/page2.xml` | Live (`self.UI.setXml`) — disciplines + rituals/ceremonies |
| 3 | `require("ui.ui_csheet_page3")` | `lib/csheet_page3_xml.ttslua` | Live (`self.UI.setXml`) |
| 4 | `require("ui.ui_csheet_page4")` | `lib/csheet_page4_xml.ttslua` | Live (`self.UI.setXml` from `gameState.relationships` via `Global.call("GlobalGetRelationshipsForChar", charKey)`) |
| 5 | `require("ui.ui_csheet_page5")` | `lib/csheet_page5_xml.ttslua` | Placeholder |
| 6 | `require("ui.ui_csheet")` | Templates `ui/.templates/csheet/page6.xml` + partials → `ui/player/csheets/page6_<charKey>.xml` via `npm run csheet-xp-log:bake` | **Build-baked Include** + live `setAttribute` only (no runtime `setXml`) |

Pages **1**, **6**, and **7–8** use `require("ui.ui_csheet")`. Pages **2–5** use dedicated entries so builders are not bundled into all sheet objects. Dynamic setXml pages must not use the default entry — core errors if the matching `_G.CSHEET_PAGEN_LOCAL` module was not loaded via `ui/ui_csheet_pageN_local.ttslua`. Stubs are normalized by `npm run tts-objects:fix-stubs` (page 6 Include points at `page6_<charKey>.xml`).

### Page 1 blank-base overlays

Printed face is the object `CustomImage` (author-set). XmlUI uses one `Image` per slot:

- Dots: `dot_<key>_<1..5>` — script sets `active` + `image` (`dot_yellow` / `dot_white` / `dot_grey`; Blood Potency uses `dot_red` with `dot_large` size class).
- Boxes: `box_<tracker>_<1..10>` — `box_white` / `box_grey_slash` / `box_red_x` / `box_purple` (stain) / `box_red` (impaired).

Cloud sync onto all five page‑1 sheets: `csheetPage1Boxes` and `csheetPage1Dots` (`CSheets/Page1`), `csheetPage1ConditionBackgrounds` and `csheetPage1Resonance` (`CSheets/Page1/Resonance`). A resonance or condition file is registered under its filename without `.webp` (`bg_condition_dyscrasia`, `resonance_acutelyCholeric`).

When editing `page1.xml` offsets in PowerShell, use single-quoted strings — double-quoted strings expand `$850` / `$0` inside coordinates and silently corrupt them (`850`→`85`, `-940`→`-94`).

### Page 2 dynamic disciplines

Blank disciplines area on the tile; runtime XmlUI builds a 2×3 discipline grid (`discName_<key>` + `page2_dotline` + fill overlays) and optional rituals/ceremonies section (`divider_rituals` / `divider_ceremonies` / `divider_ritualsAndCeremonies`). `stats.disciplines` keeps full PCS rows (`powers`, `rituals`, `ceremonies`) after bootstrap.

**Generated XML conventions** (`ui/.templates/csheet/page2.xml` and `partials/page2_*.xml`; the builder only fills the slots):
- One page‑2 `<Defaults>` block with the author-tuned class values (no stale 280px / old spacing left to fight them). `paper_root` uses `class="page_root"` only — never `padded_border`, whose padding would override `page_root`.
- Dot fills use class `page2_dot_fill` plus inline `offsetXY` (`0 2` … `140 2`). **Fill `active`/`image` are baked into the dynamic XML** at remount (so empty tracks are not waiting on setAttribute). Deferred `setAttributes` still refreshes after remount for condition/temp deltas. Discipline dotline wrap + fills row use `preferredHeight="63"`.
- Rituals/ceremonies (same Defaults block, not a second one): `page2_dotline_wrap_rc` is 200px wide with zero padding; the column row does not stretch (`flexibleHeight="0"`); each name row is 60px and does not force its children wider; vertical spacing inside a column is 0.
- Power lines: eight-space indent and `\n` between levels via `UI.setAttribute` after remount (XML `text="…"` collapses newlines to spaces). Same-level names still joined with `◆`.
- Script-touched ids: `paper_root`, `pageForward`, `pageInner`, `page2_dynamic`, `dot_<key>_<n>`, `dot_rc_<L|R>_<row>_<slot>`, `condition_container_<1..8>` and its `_background`, `_title`, `_sub_title`, `_description`, `_duration`. Other nodes use `db_…` ids for live tuning.
- A page 2 condition card (`partials/page2_condition_card.xml`) is built only for a condition that is on the sheet, up to eight. Placement is the `condition_slot_1` … `condition_slot_8` classes in that page's Defaults. Each card is filled with `IMAGE`, `TEXTCOLOR` (`white`, `gold`, or `red`, applied as `text_white` / `text_gold` / `text_red` on the title and subtitle), `TITLE`, `SUBTITLE`, `DESCRIPTION`, and `DURATION`. An empty slot is left out. Page 1's dyscrasia and resonance start hidden and appear only when that player has them. A change to the cards rebuilds page 2 so the text color class updates.

**Cross-script ownership:** Page‑2 object scripts must not store Global-owned ritual/ceremony/power row tables in local arrays. Copy the scalar fields you need (`name`, `level`) into a fresh table owned by the object script (same rule in `lib/csheet_page2_xml.ttslua` and `lib/pc_sheet_collect.ttslua`). Otherwise TTS throws `Attempt to perform operations with resources owned by different scripts`.

**Page 3:** Call `GlobalPage3AdvantageLists` with a bare `playerID` string only. Global loads the row, paints StatMod (`lib/mechanic_params.page3Lists`), and returns **JSON**. The object script `JSON.decode`s into locally owned tables. Passing merged `stats`/`mechanics` back, or returning nested tables from `Global.call`, triggers load-time `resources owned by different scripts` spam (`listsFromGlobal`).

Cloud sync onto all five page‑2 sheets: `csheetPage2DisciplineNames`, `csheetPage2Dividers`, `csheetPage2Dotlines`, and `csheetPage2Dots` (`CSheets/Page2`), plus `csheetPage2Conditions` (`CSheets/Page2/Conditions`, registered as `bg_condition_<name>`).

```text
npm run cloud-asset-sync -- --job csheetPage1ConditionBackgrounds,csheetPage1Resonance,csheetPage2Conditions
```

Runtime `UI.setXml` strings cannot resolve editor `<Include>`; pages 3–4 prepend `lib/csheet_defaults_xml` via Lua and must not embed `<Include src="csheet_defaults.xml" />` in `ui/.templates/csheet/pageN.xml`. Every sheet image row on Pages 1–6 comes from `assets/CSheets/` (`PageN/` for one page's art, `Page1/Resonance/` and `Page2/Conditions/` for those page's extra art, `Shared/` for art several pages use, `Page4/Portraits/<key>Portrait.webp` for relationship portraits) via the `csheet*` jobs in `.tools/cloud-asset-sync.jsonc`; rows no job writes are purged. Add a portrait by dropping the file there and running `npm run build:full` with TTS closed.

### Page 4 relationships

`gameState.relationships[entryKey]` is the authority (`core/relationships.ttslua`). `S.validateState` seeds it once from `lib/json/PC_Relationships.json` (embedded in `lib/pc_relationships_data.ttslua`) when a save has none; editing that JSON afterwards does not change a live save. Edit relationships from the Storyteller Dashboard PCs tab Page 4 (`relationshipUpsert` / `relationshipDelete` in `dashboard/pc_sheet_relationships.ttslua`), which refreshes the sheets of every PC linked before or after the edit. The page fingerprint covers every shown field, so any change repaints Page 4. A PC may have zero or several touchstones and sires; extras stack under the first in the same column using the indexed "other" partial (the singleton partials have fixed ids). The builder copies each entry into object-owned tables before sorting (same cross-script ownership rule as Page 2).
