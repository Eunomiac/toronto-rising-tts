# Player Map Data Pipeline

## Agent Routing

Read this when:
- changing district or region geometry
- importing district/site content from Google Sheets
- changing the public data schema, generated GeoJSON, map diagnostics, or build-time privacy filter

Sources of truth:
- `Toronto Rising Map.svg` once copied into the Player Map's tracked source-data directory, for district and region geometry
- Toronto Rising `EXPORT_LOCATIONS_DISTRICTS` and `EXPORT_LOCATIONS_SITES`, for authored location content
- `.dev/Chronicle Data/Spreadsheet Export Contract.json`, for the exact Sheet contract
- `.dev/scripts/lib/sheet_exports.js`, for fetching and validating the production exports

Verification:
- run schema, identity, topology, bounds, and public-field checks
- inspect the generated diagnostic map over the live basemap before accepting geometry changes

Status:
- current for surface geometry, PATH extraction, runtime normalization, the first player-safe Sheet projection, and FULL-build integration; full visual diagnostics remain Phase 2 work

## Principle: One Owner Per Fact

The SVG owns surface-district and region shapes. A build-time OpenStreetMap extraction owns the PATH network geometry. The Sheet owns authored rules and descriptive content. Small checked-in configurations may own intentional exceptions such as Sheet-only districts, PATH extraction bounds, and reviewed exclusions. Generated files own nothing.

Do not:

- hand-edit generated GeoJSON
- copy Sheet values into React components
- parse `lib/locations_catalog.ttslua` as a web-data source
- fetch an informal Sheet tab directly in the browser
- put Storyteller-only columns into a client bundle and rely on the UI to hide them

## Canonical Inputs

### Geometry

Planned tracked source:

```text
data/source/toronto-rising-map.svg
```

The prepared SVG has one artboard/view box of `0 0 4318 5400`, a `DISTRICTS` group containing the 32 geographically relevant districts, and a `REGIONS` group containing `TheBarrens`, `TheRack`, and `AnarchFreeZone`. Its features use stable TTS-compatible keys. Some features are `<path>` and some are `<polygon>`; both are valid input. Compound paths and their `fill-rule` must be preserved during parsing.

The original SVG is the editable source. Runtime normalization is a reproducible
build step and must not silently replace the SVG.

### Authored location data

Use the existing production ranges in the Toronto Rising workbook:

- `EXPORT_LOCATIONS_DISTRICTS` — 36 records and 22 fields under the current contract, including `Aspect Advantage`
- `EXPORT_LOCATIONS_SITES` — site content and runtime metadata under the current contract, including `Map Icon`, `X`, `Y`, and `Show On Map`. The public map still projects only the fields named in `data/public-data-policy.json`.

The district export deliberately includes four non-geographical runtime districts in addition to the 32 mapped districts. A reviewed coverage manifest must identify those exceptions; the pipeline must not assume that every Sheet district requires a polygon or silently ignore an unmatched key.

The importer must call the existing validated loader in `.dev/scripts/lib/sheet_exports.js`. It must not duplicate the Google URL, CSV parser, header rules, or value normalization. During FULL, it must consume the exact temporary snapshot supplied through `TR_EXPORT_SNAPSHOT`; it must not make a second live Sheet request. That keeps the Player Map, TTS, and the Storyteller Dashboard on one coherent build snapshot.

## Build Stages

```text
canonical SVG --------------------> parse and normalize geometry ---+
                                                                  |
Toronto Rising EXPORT_* -> validated shared Sheet loader -> public join -> validated public map package
                                                                  |
reviewed public-field allowlist -----------------------------------+
```

The build performs these stages; only the richer visual diagnostics remain planned:

1. Load and validate the existing Sheet export snapshot.
2. Project Sheet rows to an explicit player-safe schema. Unexpected fields never pass through automatically.
3. Parse `DISTRICTS` and `REGIONS`, accepting paths, polygons, and compound paths while preserving IDs, holes, and fill rules.
4. Normalize very narrow gaps and deliberate overlaps according to a documented tolerance and winner order.
5. Georeference SVG coordinates to longitude/latitude using reviewed ground-control points.
6. Join geometry to public district data by exact key.
7. Validate keys, geometry, bounds, properties, and privacy rules.
8. Convert the checked-in, dated OpenStreetMap PATH snapshot into separately validated route, entrance, interaction, and label outputs.
9. Write generated public assets and diagnostic artifacts.

## Geometry Normalization

The Illustrator source contains small gaps and may contain small deliberate overlaps created during hand repair. Normalization should make the mapped district coverage topologically consistent without changing the recognisable district boundaries.

Required behavior:

- Ignore `REGIONS` when partitioning district overlaps; regions are intentionally allowed to span many districts.
- Convert all supported SVG shapes to a common polygon representation.
- Preserve holes. Respect both explicit `fill-rule="evenodd"` and the SVG default nonzero rule.
- Snap or fill only gaps below an agreed map-space tolerance.
- Resolve overlaps according to the explicit priority in `data/district-priority.json`. The reviewed order records the Illustrator `DISTRICTS` layer from top to bottom; the build must not infer it from SVG paint order or a developer's memory.
- Preserve the winning district's original outer edge wherever possible and cut only the overlap.
- Report rather than repair gaps or overlaps above the safe tolerance.
- Reject invalid rings, self-intersections that cannot be repaired unambiguously, empty features, duplicate IDs, and unexpected transforms.

Every run should emit a visual diagnostic showing:

- remaining gaps
- removed overlap fragments
- boundary movement beyond the tolerance
- invalid or unmatched features
- the final districts over a street basemap at several representative zoom levels

The original and final area of each district should be recorded so an unexpectedly large change is obvious even when it is hard to spot visually.

The current runtime pipeline canonicalizes every district with a polygon union.
That repairs unambiguous self-intersections such as the diagonal wedges formerly
visible in Yorkville and the Bay Street Financial District. It then expands every
district by the reviewed `expansionMetres` tolerance (currently 2.35 metres,
approximately one source pixel) and processes the priority manifest from top to
bottom. Each winner cuts its occupied area from every lower-priority district.
This is the build-time equivalent of the planned sequential Pathfinder operation.

`scripts/lib/normalize-districts.mjs` owns the implementation. Every data build
writes `data/diagnostics/normalization.json`, including each district's source,
expanded, and final area plus the overlap removed. It fails if the manifest is
incomplete or duplicated, a district becomes empty, or more than 0.01 square
metres of pairwise overlap remains. The normalized geometry is the geometry
written to `public/generated/districts.geojson`.

`data/diagnostics/map-visual-diagnostics.geojson` records the source and final
boundaries, area added and removed by normalization, each sequential overlap
cut, remaining enclosed gaps and overlaps, and control/validation
georeferencing residuals. `npm run diagnostics:view` opens the generated
interactive review map over OpenFreeMap with whole-city, downtown, and island
presets. The viewer and GeoJSON are checked for staleness by `data:check` and
must not be hand-edited.

## PATH Network District

PATH is a fictional network District rather than a surface polygon. Perfect
agreement with the officially branded real-world PATH system is neither required
nor desirable: the chronicle emphasizes an unusually large, complicated, and
maze-like underground network.

Generate PATH from a dated OpenStreetMap snapshot using a deliberately broad,
checked-in downtown catchment. Include every mapped pedestrian route in that
catchment that is identified as indoor, underground, tunnelled, covered, or on
a negative level. Candidate route types include corridors, footways, pedestrian
ways, stairs, and escalators. Do not require official PATH branding. After
extraction, keep only the longest chain of ways that touch one another and drop
the stray fragments, so the published network reads as one connected underground
system.

The extraction rules are the source of truth. Keep only a small reviewed
exclusion list for obvious false positives rather than curating the network way
by way. Record the extraction date, geographic bounds, OpenStreetMap element IDs,
and attribution in the generated provenance manifest. Players' browsers consume
the validated generated snapshot and never query Overpass directly.

Generate separate outputs for:

- the visible PATH `MultiLineString` network
- entrances, elevators, and other useful vertical connections as point features
- a wider derived interaction corridor for reliable mouse and touch selection
- one deliberately positioned label point, so PATH receives one label rather
  than one label per disconnected route component

PATH joins the Sheet district record by its exact key like any other District,
but it is exempt from surface-polygon topology and coverage checks. Its network
geometry receives route validity, bounds, provenance, and non-empty checks
instead.

This is implemented by `scripts/fetch-path-osm.mjs`,
`scripts/lib/path-network.mjs`, and `data/path-network.json`. `npm run
path:refresh` is the explicit network update command. It stores the complete
dated Overpass response in `data/source/osm-path-snapshot.json`; ordinary builds
consume that snapshot without making a network request. The current checked-in
snapshot contains 1,517 route ways and 329 entrance or vertical-connection
nodes. The public projection strips the raw tags down to the exact fields the
map needs, clips routes to the reviewed catchment, derives a wider selectable
corridor for each route, and records the query hash plus every included OSM
element ID in the manifest. Both generation and browser loading fail on empty,
malformed, out-of-bounds, count-mismatched, or provenance-mismatched data.

## Orientation streets

Yonge, the Gardiner, the Don Valley Parkway, Bloor, Dundas, Front, Spadina, Ossington, and St. Clair are drawn from a dated OpenStreetMap extract, not from the live street tiles. Those tiles keep the road names on a label layer. That layer's geometry is broken into short pieces and leaves the smaller streets out when the map is zoomed out, which is why the highlighted streets had gaps. The map draws `public/generated/orientation-streets.geojson` instead.

`npm run streets:refresh` from `.dev/player-companion-app` updates the extract. Ordinary builds read `data/source/orientation-streets-osm.json` and do not call Overpass. The build fails if any street in `data/orientation-streets.json` has no matching way.

## Georeferencing

SVG pixel coordinates cannot be placed accurately on a live street map until they are tied to real-world coordinates. Use a reviewed set of ground-control points distributed across the map rather than inferring the transform from the artboard corners alone.

The first geometry spike should:

1. Choose clearly identifiable intersections or landmarks near the north, south, east, west, and centre of the map.
2. Record each SVG coordinate and corresponding longitude/latitude in a small tracked calibration file.
3. Fit the simplest transform that meets the accuracy target.
4. Measure error at additional landmarks that were not used to fit the transform.
5. If one transform cannot align the whole map, stop and decide whether to use a more flexible warp or treat the artwork as a raster overlay instead of quietly distorting district boundaries.

The calibration file, not generated coordinates, is the editable source for georeferencing.

Phase 1 now uses a rectangle-preserving Web Mercator least-squares transform.
Source x maps only to Web Mercator x and source y maps only to Web Mercator y,
which matches the north-up rectangular raster and prevents perspective or
keystone distortion. The four fitting intersections were rechecked against the
source raster and OpenStreetMap road centrelines. The current fit reports about
25 metres control RMS and 50 metres at the independent University/Queen
checkpoint. Centre Island, Billy Bishop Airport, the harbour shoreline, and the
central street grid were also compared visually over the live basemap. Expand
the control and validation set before geometry is called final, but do not
return to an exact four-point projective fit. A reviewed `0.998` horizontal
scale adjustment is anchored at source x=0, preserving the aligned west edge
while contracting the east side by 0.2 percent. The author's subsequent live
visual calibration is also tracked in `data/calibration.json`: horizontal scale
`0.996`, vertical scale `1.0025`, 9 metres east, and 11 metres north, anchored
at the west and north edges. The effective horizontal scale relative to the
original fitted transform is `0.994008`.

For final visual refinement, `/?calibrate=1` exposes a live Web Mercator
calibration panel. Its scale controls preserve horizontal and vertical edges;
its position controls are measured in map metres. The panel persists temporary
values in local storage and copies an exact JSON report. Those values are
relative to the currently generated geometry and must be reviewed and promoted
to `data/calibration.json`; browser-local settings are not a source of truth.
Increment `calibration.revision` whenever a result is promoted so stale
browser-local corrections are not applied a second time.

## Public Output

The public package contains:

```text
public/generated/districts.geojson
public/generated/regions.geojson
public/generated/sites.geojson
public/generated/labels.geojson
public/generated/path-district.json
public/generated/path-routes.geojson
public/generated/path-entrances.geojson
public/generated/path-interaction.geojson
public/generated/path-label.geojson
public/generated/city-markers.geojson
public/generated/basemap-masks.geojson
public/generated/basemap-mask-labels.geojson
public/generated/map-data-manifest.json
```

Each geographical feature needs a stable exact key. Other content should be present only when required for rendering or a player-facing panel. Keep large prose or frequently changing data separate from geometry if doing so improves caching and updates.

The generator derives exactly one in-feature label point for every district
and region after normalization and calibration. Labels use this point source,
not the multipart polygon sources, so MapLibre cannot repeat one name across
several polygon parts or internal tiles. These generated points are the stable
fallback. At runtime, districts are clipped to the viewport and the single
label is placed in the largest visible polygon, with work throttled while the
map moves and finalized on movement end. Region labels retain their generated
anchors.

The manifest records:

- schema version
- source export package names
- source and output hashes
- generation time for deployed artifacts
- calibration version
- counts of Sheet rows, mapped features, exceptions, and warnings

The browser consumes only generated public files. It does not call Google Sheets directly. This avoids CORS and availability problems, ensures schema validation happens before release, and gives every deployment one coherent data snapshot.

The original illustrated map is not a planned runtime raster layer. Its reusable district and region geometry is extracted into GeoJSON and placed over the live basemap.

## Public Field Allowlist

`data/public-data-policy.json` is the reviewed privacy boundary. The first public district projection contains only:

- `Key`
- `Name`
- `Hunting Difficulty`
- `Resonance Plus`
- `Resonance Minus`

The public property names are `key`, `name`, `huntingDifficulty`,
`resonancePlus`, and `resonanceMinus`. The generator constructs these objects
field by field and the browser validates the exact property set again at load
time. A new Sheet column therefore cannot enter the site accidentally.

The same policy records the four reviewed Sheet-only districts: `PATH`,
`Sewers`, `Streets`, and `Subway`. They are required in the validated Sheet
snapshot but are deliberately exempt from the 32 surface-polygon join. PATH
will receive its separately generated network geometry; the other three are
runtime abstractions without Player Map geometry.

A site appears on the map only when its export row has a map icon and both X and Y. Rows without those three values stay out of `sites.geojson`. Rows that share a Subtitle are one hub: one icon, one coordinate, and the subtitle as the public name. The published properties are only `key`, `name`, `districtKey`, `icon`, and `hub`. Aspect text, resonance, conditions, sound, and the rest of the sites sheet stay in the private snapshot.

Domain-control values, aspects, conditions, sites, and future NPC-activity fields must not be assumed public merely because they exist in a link-viewable Sheet. Add them only through an explicit decision. New Sheet columns do not automatically enter the Player Map.

## Sheet Snapshot Modes

`npm run data:build` always calls the production loader in
`.dev/scripts/lib/sheet_exports.js` and validates the exact shared export
contract. It chooses the snapshot in this order:

1. `TR_EXPORT_SNAPSHOT`, when the FULL pipeline supplies its temporary shared snapshot.
2. The validated Storyteller Dashboard snapshot cache, when it exists during local development.
3. A fresh production Sheet fetch, when neither shared source is available.

Use `npm run data:refresh` to force a fresh fetch while developing the Player
Map. The manifest records the snapshot mode, workbook ID, fetch time, export
names, source-row hash, safe fields, row counts, and reviewed Sheet-only
exceptions. `snapshotMode` is provenance for the process that last wrote the
files: FULL records `shared-snapshot`. A later local `npm run dev` reads the
same Dashboard cache and would call that run `validated-cache`. The freshness
check ignores that label, so a successful FULL does not look stale when the
local map starts. Player browsers still load only generated files and never
contact Google Sheets.

If some rows or values change visibility during play, a static public file is insufficient. Those values must be served through an authenticated API that returns only what the current player is allowed to know.

## Validation Gates

The build must fail on:

- a missing, blank, or duplicate feature key
- an unexpected geographical SVG key or a required mapped Sheet key with no feature
- an unreviewed Sheet-only exception
- malformed or out-of-bounds coordinates
- invalid public output schema
- unsupported SVG elements or transforms
- a large or ambiguous topology repair
- an unexpected field entering the public projection
- Storyteller-only data detected in the public output

Warnings are appropriate only for reviewed, bounded conditions such as a tiny repair within tolerance. The deployment should preserve the warning report as an artifact for inspection.

## Publication Cadence

Sheet edits do not become live merely because the Sheet changed. The deployed site contains the validated snapshot produced by its most recent successful FULL build.

Publication is part of the existing TTS FULL pipeline:

1. Perform the pipeline's existing approved Sheet write-backs.
2. Fetch and validate the production export snapshot once.
3. Pass that snapshot to TTS, Dashboard, and Player Map generators through `TR_EXPORT_SNAPSHOT`.
4. Generate and validate the player-safe public map package.
5. Run the Player Map type checks, tests, production Vite build, and focused browser smoke.
6. Complete the remaining TTS asset joins, save bundling, and session-start build.
7. Only after all earlier stages succeed, publish the already-validated Player Map build to Cloudflare Workers.
8. Refresh the private Storyteller Markdown snapshot of player Projects (`.tools/export-player-projects.cjs` → dated `Player-Projects-<in-game-date>.md` in the ChatGPT local project's Player Project Status folder). Same-day unchanged data is skipped; changed data uses `-b`, `-c`, …. Soft-fails so a Companion fetch blip does not undo a successful publish.

A failed FULL build must not publish a partial or newer map-data snapshot. Cloudflare deployment remains the terminal *remote* side effect and should be atomic. The player-Projects Markdown write is a local follow-on. If the generated public data and application build are unchanged, the deployment step may report that there is nothing new to publish.

This order is implemented in `.dev/scripts/run_export_build.js` and protected
by a focused ordering test. `npm run player-map:deploy` is the intentional
map-only release and troubleshooting command. `npm run player-map:publish` is
the unchecked terminal action used only after FULL has already passed the map
checks. `npm run player-projects:export` refreshes the Markdown alone.
`TR_SKIP_PLAYER_MAP_PUBLISH=1` / `TR_SKIP_PLAYER_PROJECTS_EXPORT=1` are
explicit offline/CI escape hatches. The author's regular successful FULL run
remains the normal release route. Do not fetch raw Sheet rows in each player's
browser merely to make updates immediate.
