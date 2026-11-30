# Mobile Design Document

## Changes - General

### Sidebar Buttons

-[✅] hover-over effects are still being applied in mobile mode, and 'sticking'. Can't you remove all `:hover` selectors from all mobile styles to prevent this?
-[✅] dropdown menus still do not occupy enough vertical space. The menu should not cut off until it is within minimal padding of the bottom edge of the viewport in all orientations, and it should cover up the district panel if visible while open
-[✅] [HORIZONTAL VIEW] Dropdown menus have significant problems in horizontal mode:
  *[✅] In horizontal mode, drop-down menus should have their left edges aligned with the left edge of the header (for menus that slide open to the right), or have their right edges aligned with the right edge of the header (for menus that slide open to the left). In both cases, and their top edges should be aligned flush with the bottom edge of the header
  *[✅] **Map Layers:** When opened, the header should appear above other icons to the right.
  *[✅] **Sites:** As above, plus the two-column menu overflows the right of the screen; shifting the menu so its left edge aligns with the header left edge may fix this.
  *[✅] **Domains:** As above, including both overflow and failing to appear above icons to the right
  *[✅] **Coteries:** Menu is wider than it needs to be, and the header expands too far to the left (see `.dev\player-companion-app\dev\Mobile Design Document\images\Too-Wide, Misaligned Menus.jpg`)
  *[✅] **Hunting:** As above.
  *[✅] **Homestead:** As above.
-[✅] Whenever a menu item is clicked, its menu should automatically close.

#### Homestead Overlays
-[✅] in both horizontal and vertical orientations, move the homestead blurb banner to the bottom LEFT of the screen. When a district is selected and the district panel fills the bottom of the screen, the homestead banner should move up so that it is just above the top right corner of the district panel, no higher than that
-[✅] homestead blurb menus should smoothly animate opening and closing


### Map Navigation
-[✅] site labels should appear at zoom levels above 13.5
-[✅] regardless of how large a District is, when the map pans to a district (e.g. because it was selected), the minimum zoom level should be 13.5 (allowing site labels to show up). Center the viewport on the district name label (not the polygon midpoint — islands/water districts otherwise drift south/west)
-[✅] the toronto indicator that appears at very low zoom levels is not aligned with the city; it appears to be pointing to a location somewhere north of Toronto
-[✅] when the map auto-pans to Toronto (e.g. on initial load or due to a toronto locator click), the zoom level should be set at 12.5, enough for most labels and site icons to appear
-[✅] upon selecting a hunting overlay, the zoom level should be set to 11.5, centered on Toronto. Hunting overlays should not automatically close until the zoom level falls below 10.3

### District, Site & Site HUB Graphic Views
-[✅] the initial view for all graphics should extend _almost_ to the very edge of the viewport, taking up as much space as possible while retaining _minimal_ padding around the edges of the viewport _and_ while showing the entire graphic at once. Currently, District and Site cards are being displayed far too small, and Site HUBs are initializing zoomed in instead of fully visible
-[✅] pinch zoom does not appear to be enabled for these graphics. All graphics should be pinch-zoom and pannable
