# Cloud asset sync

`assets/` (gitignored) mirrors the Steam Cloud folder **Vampire the Masquerade 5E/** one-to-one and is the source of truth for every asset link the mod and the Storyteller Dashboard use. `npm run cloud-asset-sync` (part of `npm run build:full`) pushes `assets/` to Cloud, then rewrites every output from the resulting links. No link is typed by hand.

## Agent Routing

Named portrait recipients in `EXPORT_CHARACTERS_NAMED` may include `coterie` alongside the five PC keys. `csheetPage3Portraits` and `csheetPage4Portraits` route PC assignments to their Advantage and relationship pages. `coteriePortraits` routes coterie assignments to Global Custom UI Assets. These jobs read `assets/NPC Art/Portraits/npcPortrait_<key>.webp` and register `npcPortrait_<key>`, including inherited variant filenames. Removing a recipient purges that image from its previous destination on the next sync.

Court Backgrounds, Merits and Flaws accept an optional `portrait` field containing the Global asset reference, for example `"portrait": "npcPortrait_theAristocrat"`. This matches the field used by Page 4 relationships. Seed entries live in `lib/json/Coterie.json` and runtime entries in `gameState.coterieData`. Court XML reserves a hidden image on each Advantage, so later state changes can show or clear a portrait through the normal Court attribute reconciler.

Read this when:
- adding, renaming, or removing an asset, or a job in `.tools/cloud-asset-sync.jsonc`
- touching `.tools/cloud-asset-sync.js`, `.tools/tts-cloud/**`, generated `lib/cloud_*.ttslua`, or `lib/json/cloud-assets.json`
- code needs an image/model/audio URL (never paste a `steamusercontent` link; add a job and read the generated module or manifest)

Source of truth:
- `assets/` + `assets/.cloud-ledger.json` (what was synced: relPath → Cloud key, URL, size)
- `.tools/cloud-asset-sync.jsonc` (jobs), `.tools/cloud-asset-sync.js` (engine), `.tools/tts-cloud/lib/push.js` (push plan, deletes)

Verification:
- `npm run cloud-asset-sync:test`, `npm run cloud-asset-sync:dry-run`, `npm run cloud:push -- --dry-run`

Author guide: [`.dev/!! User Guides/Cloud Assets — Step by Step.md`](../.dev/!!%20User%20Guides/Cloud%20Assets%20%E2%80%94%20Step%20by%20Step.md). Cloud tooling: [`tts-cloud/README.md`](tts-cloud/README.md).

Status:
- current

## Run order

1. **Push** (`push.js`): uploads new/changed files, index-moves relocated ones (same name and content in another folder keeps the URL), plans deletes for files removed locally, and downloads deletion candidates that remain protected into `assets/Protected Cloud Files/` with an `index.json` explaining their references. Skipped with a warning while TTS is open (TTS keeps its own index copy). Ignores the read-only `assets/Save Only/` and `assets/Protected Cloud Files/` mirrors, plus `assets/images/` (old repo art, untracked; safe to delete).
2. **Jobs**: each job scans its folder (non-recursive unless `recurIntoSubfolders`), maps file names through its pattern, and reads URLs from the ledger.
3. **Save retarget and write.** A local file that replaces an older Cloud file of the same path rewrites every link in the current save (`tts-assets.config.json` `defaultSaveName`, normally save 230) from the old upload to the new one. That includes card faces, tile images, decals, UI rows, and links inside saved scripts, including links no job owns. The rewrite is skipped until the new upload is in the ledger, so a push that TTS blocked does not point the save at a link that does not exist yet. Global/object Custom UI rows and object image fields are written in the same save pass, after `backupSaveBeforeWrite`. Full then injects scripts and copies this save to `TS_Save_9001.json`, so the session-start save inherits the new links. Older saves are not rewritten.
4. **Lua modules** and the **manifest** `lib/json/cloud-assets.json` (`jobs[id].rows[{path, name, sha1, url, size}]`, every job).
5. **Deletes**: Cloud copies of removed files go only when the current save (including its embedded Lua), repo code, and other mods' saves no longer use them. Otherwise **KEPT** with a warning naming what still uses it; the ledger keeps the entry so a later build retries. Older Toronto Rising saves are listed, not protected.
6. **Consolidate** (`npm run cloud:consolidate -- --apply`, after sync in `build:full`): Cloud files the current save uses that no job owns (TTS pop-up uploads, top-level / legacy orphans) are index-moved into `Save Only/<Objects|Decals|Object UI|Global UI>/` and downloaded into `assets/Save Only/`. Links do not change. Skipped with a warning while TTS is open.

## Job fields

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Unique id; manifest key. |
| `folder` | yes | Path under `assets/` (= under the Cloud root). |
| `output` | yes | `GlobalCustomUIAssets`, `ObjectCustomUIAssets`, `ObjectImage`, `LuaModule`, or `Manifest`. |
| `filenameToNameSearchPattern` | yes | `^…$` regexp on the file name. Must contain a literal outside its capture groups beyond the extension (`^token_(.*)\.webp$`, not `^(.*)\.webp$`); otherwise the job is **skipped** with a warning and its outputs are left alone. |
| `filenameToNameReplacePattern` | yes | Asset name (`siteCard_$1`). Its literal prefix is the job's purge family. |
| `recurIntoSubfolders` | no | Include subfolders. |
| `targets` | ObjectCustomUIAssets | Target group name, GUID, or a list mixing both. |
| `ownsAllRows` | no (ObjectCustomUIAssets) | Purge every row on the target that no job wrote. |
| `purgePatterns` | no (save-row jobs) | Extra regexps of names this job owns. `[]` is rejected. |
| `field` + `objects` | ObjectImage | Dotted save field (e.g. `CustomImage.ImageURL` or `CustomAssetbundle.AssetbundleURL`) and `{ assetName: GUID \| list \| group }`. A missing GUID stops a direct sync. FULL records it, injects scripts, then stops before the session-start copy. |
| `module` | LuaModule | `lib/cloud_<name>.ttslua`, returning `{ [name] = { filename, URL } }`. |

`targetGroups` (top of the config) names reusable GUID lists, such as `csheetPage1` and `pcSeatFigurines`.

## Ownership and purge

- A save-row job purges, on each target: names in its family, names it wrote last run, and `purgePatterns` matches. With `ownsAllRows`, every name no job writes.
- Names any job writes on the same target are never purged by another job.
- **HOLD**: a job with files not yet in the ledger (push skipped) keeps its previous manifest rows and counts them as owned.
- **NO PURGE**: while a held job on a target has never run, nothing is purged on that target.
- **DUPLICATE LOCAL**: one Cloud key (SHA1 + name) can live in one folder only. A second identical file gets no ledger entry and holds its job forever; shared art needs one home folder (for example `CSheets/Shared`).
- **STRAY**: a file in a job folder that matches no job's pattern.
- Fallback sources never override job-owned names.
- Replace a job-managed file in place to keep its save bindings. For the session-start audit, when the old URL is gone and the new URL uniquely maps to the reviewed `Existing mirror paths` entry, the build reuses an agreed `Keep` or `Prune` decision and reads size from the new upload. An explicit decision on the new URL wins. Purge and investigation decisions stay attached to their reviewed URLs.

## Consumers

| Output | Read by |
| --- | --- |
| `lib/cloud_memoriam_panels.ttslua` | `lib/constants.ttslua` (`C.MemoriamSkyboxes[*].panelA–D.url`) |
| `lib/cloud_dice.ttslua` | `core/st_dice.ttslua` (`DIE_ART`) |
| `lib/cloud_companion_toggle.ttslua` | `lib/companion_toggle.ttslua` |
| `lib/cloud_blood_potency.ttslua` | `lib/blood_potency_constants.ttslua` (thin; safe for CSHEET object scripts) |
| `lib/json/cloud-assets.json` | `npm run npc-art:urls` → `lib/npc_art_urls.ttslua`; dashboard |
| Save rows / object images | TTS directly (sheet pages, dice in bags, PC seat figurines, HUD) |

Object scripts may only `require` thin generated modules (`lib.cloud_*`), never `lib.constants` or `core.*`.

## Dashboard

The dashboard server serves art straight from `assets/`: `/sheet-art/<name>` (sheet page folders, including `Page1/Resonance` and `Page2/Conditions`, and NPC portraits) and `/figurine-images/` (NPC figurines). No copies under the dashboard tree.
