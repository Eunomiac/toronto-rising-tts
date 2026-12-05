# Toronto Rising Player Companion

The phone site for the map and Deck of Complications games. A FULL build publishes this app to the existing map address, `https://toronto-rising.player-companion-app.workers.dev`. The Storyteller Dashboard reads finished games from this app. This app does not call the dashboard or Tabletop Simulator.

Deck card rules and style notes live under [`dev/Deck of Complications Game/`](./dev/Deck%20of%20Complications%20Game/). Card art, the playmat, and overlays live in [`assets/`](./assets/) and are copied into `public/assets/` by `npm run assets`.

Local map and pins: `npm run dev` (port 5174). Deck games also need `npm run dev:worker` (port 8789). The Vite server sends `/api/sessions`, `/api/create`, `/api/host`, and `/parties` to that worker. If the worker is not running, the games list is empty and the map still opens.

For a local worker, copy `.dev.vars.example` to `.dev.vars` and put the same `HOST_SECRET` in the dashboard's `COMPLICATIONS_HOST_SECRET`. Point the dashboard at `http://127.0.0.1:8789` for `COMPLICATIONS_API_URL`. `PUBLIC_ORIGIN` stays `http://127.0.0.1:5174` so the storyteller and player links open the Vite app.

Dashboard environment, aimed at this app once it is deployed:

- `COMPLICATIONS_API_URL` — companion origin (preferred for deck + chronicle push)
- `COMPLICATIONS_HOST_SECRET` — same value as the companion `HOST_SECRET`
- `PLAYER_MAP_ENDPOINT` — companion origin (pins; also a chronicle-push fallback origin)
- `PLAYER_MAP_SESSION_CODE` — e.g. `tts-tr` (pins + chronicle path)
- `PLAYER_MAP_PUSH_SECRET` — live map pins only (not chronicle)

Chronicle snapshot (Merger U7a):

- `GET /api/session/:code/chronicle` — public read of the last Dashboard push (404 until first push)
- `POST /api/session/:code/chronicle` — host write; header `x-host-secret` = `HOST_SECRET`

Create the worker secrets with `wrangler secret put HOST_SECRET` and `wrangler secret put PLAYER_MAP_PUSH_SECRET`.

The pages below are the map notes carried over with this app.

# Toronto Rising Player Map

Public, player-facing interactive map for the Toronto Rising chronicle.

Public address: <https://toronto-rising.player-companion-app.workers.dev>

## Local development

**From Cursor / VS Code:** Run Task → **PLAYER MAP**. Starts the companion API worker on port **8789** (needed for Load Debug Projects, deck rooms, and chronicle APIs) and the local Vite map server, then opens the **Cursor** Chrome profile (`npm run player-map:dev` from the repo root). That local server is the one with **Debug notes**. The public map on Cloudflare does not include them. A Full build already regenerates this map data from the same Sheet snapshot as the rest of the chronicle; the local task only checks that those files are still current.

```powershell
cd .dev/player-companion-app
npm install
npm run data:build
npm run dev
```

`npm run data:build` reuses the production Sheet loader and exact export
contract. During the normal FULL pipeline it consumes the shared
`TR_EXPORT_SNAPSHOT`; during local work it uses the validated Dashboard cache
when available and otherwise fetches a fresh snapshot. Use `npm run
data:refresh` when you deliberately want to bypass the cache.

The canonical district and region geometry lives in
`data/source/toronto-rising-map.svg`. Generated GeoJSON in
`public/generated/` is reproducible and must not be edited by hand.
`data/district-priority.json` records the reviewed top-to-bottom winner order
used to close tiny gaps and cut district overlaps during every data build.
`data/diagnostics/normalization.json` records the resulting area changes and
must report zero remaining overlap.

Run `npm run diagnostics:view` to open the generated geometry review map over
the live basemap. Its controls compare source and final boundaries and can show
area added during gap repair, removed boundary area, every sequential overlap
cut, any remaining enclosed gap or overlap, and the calibration control and
validation residuals. Whole-city, downtown, and island camera presets make the
same report useful at several scales. Both diagnostic files are derived and
must not be edited by hand.

`data/public-data-policy.json` is the explicit player-data privacy boundary.
The current public district facts are name, hunting difficulty, and positive
and negative resonance. A site is public only when the export gives it a map
icon and X/Y coordinates. The generated site then carries its name, district,
icon, and whether it is a hub. Generated district, region, site, and provenance
files must not be edited by hand.

PATH uses the reviewed extraction configuration in `data/path-network.json`
and the dated OpenStreetMap response in
`data/source/osm-path-snapshot.json`. The normal build is deterministic and
never contacts Overpass. Run `npm run path:refresh` only when deliberately
updating that snapshot; review the resulting network and generated provenance
before committing it. The browser receives only the allowlisted route facts,
entrance points, interaction corridors, and one label—not raw OSM tags.

`public/generated/labels.geojson` supplies one deliberate point for each
district and region. Map labels render from those points rather than directly
from multipart polygons, preventing the same name from appearing once per
visible polygon or map tile. While the map moves, district labels are
throttled to a valid point in the largest visible part of their district and
finalized when movement stops; the generated point remains the fallback.

The local development server also shows a **Debug notes** control on the map,
Project Dashboard, and Deck of Complications. It lets the author pin numbered
feedback to a map location, board, modal, or other interface surface. Notes
persist in `agent/debug-notes.json` for the next agent session. The controls,
comments, JSON data, and API do not exist in production builds. See
[`agent/Debug Notes.md`](agent/Debug%20Notes.md) for the shared workflow.

The left **icon rail** opens Map Layers, Domains, and Sites. Map Layers lists
the four region overlays and the selectable districts (including PATH; Sewers
and Subway stay disabled until implemented). Orientation streets are always on
and follow `data/orientation-streets.json` (Primary first, then Orientation),
not the basemap's automatic road labels. PATH uses a fixed yellow legend over
the lake when that layer is on. Mapped sites are listed in the Sites menu and
drawn with their icons. Domains stays empty for now. Non-default layer choices
use the `layers` URL parameter so a shared link restores the same view.

Zooming out shows the distant city markers from `data/provincial-cities.json`
as red dots, the same treatment as Toronto, Kingston, and Montréal. The
chronicle-edge blur hides once the view is wide enough; there is no separate
Province button.

Rare fictional basemap changes use reviewed masks in `data/basemap-masks.json`
(polygon masks and georeferenced image overlays such as Giovanni Estate).
Generated mask GeoJSON must not be edited by hand.

Author GSAP experiments live in `src/gsap-effects.ts`. See `agent/GSAP Effects.md`.

## Visual calibration

Open `/?calibrate=1` to replace the district panel with the author-only visual
calibration controls. Width, height, east/west position, and north/south
position update live over the street map. The temporary result is stored in the
current browser and can be copied as JSON for promotion into the tracked
calibration data. These browser values are additional adjustments on top of the
published calibration; they do not change the public geometry by themselves.

## Verification

```powershell
npm run check
npm run test:browser
npm run test:debug-notes:browser
```

See `agent/Architecture.md`, `agent/Map Data Pipeline.md`, and
`agent/Running Tasklist.md` for accepted decisions and the phased plan.

## Cloudflare deployment

The application is deployed to Cloudflare Workers Free. Future releases use:

```powershell
cd .dev/player-companion-app
npm run deploy
```

`npm run deploy` reruns data validation, type checking, unit tests, the
production build, and the desktop/mobile browser test before publishing.
From the repository root, `npm run player-map:deploy` performs the same
intentional map-only release. The normal `npm run build:full` path consumes its
single temporary Sheet snapshot, validates and builds the map before TTS save
bundling, and calls the unchecked `publish` command only as FULL's final step.
`TR_SKIP_PLAYER_MAP_PUBLISH=1` skips only that last external action for an
intentional offline diagnostic.

To exercise the already-deployed application rather than a local preview:

```powershell
$env:PLAYER_MAP_BASE_URL='https://toronto-rising.player-companion-app.workers.dev'
npm run test:browser
```

The Worker reserves `/api/health` and session pin routes:

- `GET /api/session/:code/pins` — public allowlisted pin snapshot for `?session=` on the map
- `POST /api/session/:code/pins` — Dashboard relay only (`Authorization: Bearer` + `PLAYER_MAP_PUSH_SECRET`)

`SESSION_PINS` KV stores the last **live** pin snapshot **indefinitely** (until a later live
session overwrites it). One chronicle-wide `PLAYER_MAP_SESSION_CODE` (for example `tts-tr`) is
enough: visitors opening `?session=` that code see pins where they were during the last live
session, even across long gaps between tables. The Dashboard relay does **not** overwrite that
feed when TTS reports no live scene, and Dashboard downtime does not clear pins. The map client
also keeps its last good snapshot if a poll returns 404 or fails. Configure the Dashboard `.env`
with `PLAYER_MAP_ENDPOINT`, `PLAYER_MAP_SESSION_CODE`, and `PLAYER_MAP_PUSH_SECRET` (matching the
Worker secret) to publish during play. Restart the Dashboard after changing those values.
