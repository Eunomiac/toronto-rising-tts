# Mobile Design Document

## Changes - Vertical Orientation

### Left Sidebar Buttons

❌ after clicking on a sidebar button, the hover-over effect is applied and sticks; hover-over effect should be disabled for mobile view
  - this issue still persists: After tapping a sidebar icon, the icon slightly scales up, and the glyph turns white, just like it does when hovered over on a desktop view
❌ after clicking a sidebar button, it should smoothly move to the top of the column before expanding the menu
  - the movement of the icon to the top of the bar is instant; it should be animated smoothly via GSAP so the user sees what is happening and is not confused by an instant re-arranging of control surfaces

#### Homestead Overlays

❌ The popup containing details describing the meaning of each homestead value should initially display at top center; clicking it should open a panel containing hte description text, which should be a hair smaller in font size.
  - the popup should appear on top of both the sidebar buttons as well as the top-right game icon

### Map Navigation

❌ districts are not highlighting as the user pans over the map
  - the district-highlighting behavior should only appear when the zoom level is low enough that the district labels appear

### District Selection Panel (Bottom)


- the row beneath the district title should be divided into three cells:
  1. ✅ Positive Resonance
  2. ❌ Hunting Difficulty, displayed as a row of overlapping red droplets (svg is in assets) equal to the difficulty number
    - the droplets should be displayed as SVG images so that they can be styled with strokes and drop shadows to distinguish them
    - to 'squish' them together, do not use an `--index` based multiplier; just use a constant negative `margin-right` value _(see CSS below)_
  3. ✅ Negative Resonance

## CSS Modifications - Vertical Orientation

* **Important:** The following CSS comprises style overrides applied via the Inspector. As such, many properties can be avoided by changing the underlying properties (especially things like `unset`).
* **Important:** These CSS styles should only apply to mobile view in the vertical orientation
* **Important:** Ensure `@font-face` definitions exist for all fonts used; the files are all in the assets folder.

```css
/** HOMESTEAD BLURB **/
.homestead-blurb {
    padding: 0.35rem 0.2rem;
    transform: unset; /* Unnecessary once transform is removed from style */
    left: unset; /* Unnecessary once transform is removed from style */
    right: 0.25rem;
    top: 0.25rem;
}

.homestead-blurb h2 {
    line-height: 1rem;
    justify-content: flex-start;
}

.homestead-blurb__glyph {
    height: 24px;
    width: 24px;
}

.homestead-blurb__header {
    font-size: 0.65rem;
    white-space: nowrap;
    transform: scaleX(0.75) scaleY(1.25);
    transform-origin: left center;
}
.homestead-blurb p {
    line-height: 1rem;
    hyphens: auto;
    padding: 0 0.25rem;
}

/** ===== DISTRICTS PANEL: VERTICAL ===== **/

/** MAIN VERTICAL PANEL **/
aside.district-panel {
    bottom: -2px;
    left: -2px;
    right: -2px;
    padding-bottom: 24px;
}

/** District Title **/
h2.district-panel__title {
    font-family: 'Penumbra Flare';
}

/** Positive Resonance **/
p.district-panel__resonance.district-panel__resonance--plus {
    color: #E1C66C;
}

/** Hunting Droplets
 (drop-shadow likely won't work with a mask; need actual SVG icons) **/
span.district-panel__droplet {
    height: 14px;
    width: 14px;
    margin: 0;
    margin-right: -7px;
    filter: drop-shadow(0px 0px 1px black) drop-shadow(0px 0px 1px black) drop-shadow(0px 0px 1px black);
}

/** Homestead Ratings **/
button.district-panel__stat {
    gap: 0.3rem;
}
span.district-panel__stat-icon {
    height: 1.25rem;
    width: 1.25rem;
}
span.district-panel__stat-value {
    font-family: "0Adsans";
    font-weight: normal;
    font-size: 1.25rem;
    line-height: 1rem;
    height: 1.25rem;
}

/** District Aspects **/
button.district-panel__aspect {
    gap: 0;
    padding: 0.1rem 0.2rem;
}

span.district-panel__aspect-title {
    line-height: 1.4rem;
}

span.district-panel__aspect-content {
    hyphens: auto;
    text-wrap: pretty;
    font-family: Caudex;
    font-weight: 400;
}

/** Domain Control Strip **/
.district-panel__domain-strip-wrap {
    position: absolute;
    bottom: 0;
    margin: 0;
    left: 0;
    right: 0;
    height: 18px;
}

.district-panel__domain-strip {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    border: none;
    border-top: 1px solid #f4e8e233;
    background: #14090bf0;
}

span.district-panel__domain-strip-item {
    padding: 0;
    display: flex;
    height: 100%;
    width: 100%;
    align-items: center;
    justify-content: center;
    font-style: italic;
}

span.district-panel__domain-strip-item:nth-child(1) {
    color: #880000;
}
span.district-panel__domain-strip-item:nth-child(2) {
    color: #BB0000;
}
span.district-panel__domain-strip-item:nth-child(3) {
    color: #FF0000;
}
```

## Changes - Horizontal Orientation

### Top Bar Buttons

❌ Reduce padding on slid-out menu headers
  - expanded menu titles still take up FAR too much space; check via Playwright
❌ Allow menus to expand down nearly to the bottom of the screen, overlaid on top of the district panel if it is open
  - expanded menus are still cut off roughly 2/3 down the screen; they should be allowed to extend almost to the bottom of the viewport, overlaid on top of the district panel if there is one
❌ after clicking on a sidebar button, the hover-over effect is applied and sticks; hover-over effect should be disabled for mobile view
  - bug is still present
❌ menus towards the right edge of the screen, which are meant to expand left, slide their text elements to the left BUT the menu background itself expands to the right
❌ the chips used to disable overlays without opening the menu should appear centered and directly below the top menu button, not to the side
  - chips should be positioned _just_ beneath the icons, with the bottom tip of the diamond icons slightly overlapping the chip

#### Homestead Overlays

❌ Where the vertical styles position the homestead blurb at the top right, in horizontal mode, the homestead blurb should be positioned at bottom left, shifted up when the district panel is displayed to avoid overlapping. It should expand upwards. Otherwise, use similar styling as the homstead paragraph in the previous section -- though the panel itself can be wider and shorter.

### District Selection Panel (Bottom)
Layout and positioning is good here -- just apply the same fonts and general styles as with the vertical section.