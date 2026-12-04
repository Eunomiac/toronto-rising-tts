# Deck assets (source of truth)

Edit card art, overlays, `playmat.webp`, and related files **here**.

`npm run assets` (also part of `npm run dev` / `npm run build`) copies this folder into `public/assets/`, preserving map `fonts`, `icons`, and `images`. Do not treat `public/assets/playmat.webp` as durable — it is overwritten on every sync.
