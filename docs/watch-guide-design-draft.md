# Watch Guide — viewing layout draft

December 6, 2026. Owner-selected direction: **blue cable guide + arcade accents**,
drawing from TV Guide magazines and 1990s–2000s cable menus. The latest owner
refinement gives the selected stream most of the viewing area, with an adjustable
guide below. This is a frontend design preview, not a released guide or a new
backend integration.

## View the draft

With the usual frontend development server running, open `/watch-guide/preview`,
use **Watch Guide Preview** in the main navigation, or select its home-page feature
below the existing three feature columns. The owner approved these preview entry
points. The page still identifies its fictional programs and times at the top;
navigation visibility does not make it a live Junes guide.

The selected stream preview sits above the persistent game-channel lineup. Tekken,
Street Fighter, City of the Wolves, Smash Ultimate and other sample channels each
retain their own game's programming and identity. This latest owner direction
supersedes the first draft's prohibition on a dominant player. It retains the fixed
game lineup rather than substituting a transient list of broadcasters.

`WatchViewingLayoutComponent` gives the stream 66% of the available pane space by
default. Use the Stream size slider or drag the horizontal divider to change the
vertical split. The focused divider also accepts Up/Down, Shift+Up/Down for larger
steps, and Home/End. Reset restores the default split. Minimum heights preserve both
panes; the lower guide scrolls internally instead of extending the whole lineup
below the viewing area. At compact guide heights, secondary category/footer controls
are hidden to leave room for listings; every channel and program remains available.

## Visual direction

- A cream magazine masthead, red BattleLedger TV stamp and condensed italic heading
  add print-era contrast above the blue screen.
- Cobalt program cells, beveled borders, fixed numbered game labels and a yellow
  selected listing evoke the cable guide. These are ordinary HTML controls, not
  a screenshot of a television interface.
- Game-specific accent stripes, arcade input notation and sharp typography add the
  fighting-game character. Existing local game artwork appears in the selected
  program summary, reused through the shared catalogue.
- CRT texture is subtle, static and optional. Nothing flashes or auto-scrolls.
- On phones, the grid scrolls horizontally and vertically inside its bounded pane
  while game labels stay pinned horizontally. The full eight-channel lineup remains
  available below the selected stream.

Select a program with a click or Enter to change the selected stream preview.
Program info opens its separate information dialog; Escape closes the dialog and
restores focus. Arrow keys navigate nearby listings. The highlight controls emphasize
tournaments, podcasts or showcases without removing game channels. The texture
checkbox changes the preview's scanline treatment.

## Fullscreen and media sizing

Fullscreen uses the browser's native Fullscreen API on the selected preview pane.
The button reflects the actual fullscreen state, disables during a pending request,
and offers Exit fullscreen; Escape also returns to the guide. Unsupported browsers
receive an unavailable message. A rejected enter/exit request leaves the actual
state intact and presents a retry or Escape message. The fixture's standby disclosure
remains visible in fullscreen: this is not video playback.

Artwork currently uses contain sizing. Preserve the source aspect ratio for future
video in both resized panes and fullscreen, using letterboxing where the available
space differs from the media ratio. Do not stretch or crop a broadcast to fill the
pane. Connecting official provider embeds will also require their appropriate
iframe fullscreen permissions and Permissions Policy support; preview fullscreen
success is not verification of provider playback, autoplay or embed permissions.

## References

- [TV Guide Magazine's official 1990s cover archive](https://www.tvguidemagazine.com/archive/suboffer/1990s/)
  informed the compact editorial masthead and print contrast.
- [Prevue Channel's visual history](https://prevueguide.com/wiki/Prevue_Channel)
  informed the channel/time grid and category cues from cable program guides.
- [Prevue-style guide emulation reference](https://prevueguide.neocities.org/guides/Esquire/1)
  provides a visual example of blue guide cells, light time labels and separated
  channel identities. It is an emulation reference, not original broadcast evidence.

No TV Guide/Prevue artwork, logos or footage were copied into the application.
Existing game-asset provenance remains in `public/TournamentCards/sources.json`.

## Data and scope boundaries

`watch-guide.preview.ts` is a presentation fixture, not a proposed wire DTO.
Program names, hosts, channel numbers and the two-hour evening schedule are fictional.
The eight-game sample is illustrative, not a claim that those channels are enabled
in Junes. Local string identities never go to an API. No game ID was invented for
City of the Wolves or UMVC3, which currently lack artwork in the frontend catalogue.

The exact sample times exist only to assess a retro schedule layout. Real guide
slots require backend-owned segment/scheduling data; tournament dates and VIP
windows must never be used as confirmed broadcast slots. Showcases illustrate the
broader content direction without claiming recorded/replay support is implemented.
Junes' existing first release still covers eligible live tournaments and curated
live podcasts. The public API origin remains unconfigured.

Junes `738b743` subsequently published its QA API origin and schema-5 rollout
evidence. The [integration handoff](watch-guide-integration-handoff.md) records
what can use existing live reads, what needs a real schedule contract, and remaining
frontend playback work. The preview's 200px stream minimum and narrow mobile layout
must be revisited for actual provider embed minimum dimensions; standby resizing
tests do not establish compliant video-player dimensions.

There are no live embeds, provider requests, source-management actions or user
channel-request submissions on this page. VIP creation remains Admin-only; the
separate data-add request workflow still needs the approved contract described in
[its handoff](vip-source-request-handoff.md).

## Validation

The revised viewing layout's production build passed. Component CSS warnings remain,
including the home page, existing player card and Watch Guide main, grid, channel and stream
styles; all remain below the unchanged 4 kB error threshold. The warning threshold
remains 2 kB. The preview is lazy-loaded, and no dependency or global style was added.

All five dedicated browser checks passed for the revised layout: persistent
channels/category highlighting; stream selection, optional details/focus restoration
and arrow navigation; 390px internal scrolling with pinned labels, bounded panes
and no document overflow; slider/keyboard/pointer split adjustment; and native
preview fullscreen entry/exit with simulated rejection recovery. The successful
fullscreen transition uses Chrome's native API; the later denial is simulated.
Unsupported-browser handling is implemented, but is not separately established by
these five checks. The revised desktop and 390px mobile screenshots were visually
reviewed. App and E2E TypeScript and whitespace checks passed for the initial draft;
its dialog was also visually reviewed, and initial long-word wrapping and the
cramped mobile summary were corrected. Current browser evidence additionally
includes stream-focused and native fullscreen screenshots.

The browser suite intercepts the site's session check as anonymous and fails on
other API attempts. It runs only a loopback frontend on port 4282. Evidence is under
`test-results/watch-guide/`. These checks establish local fixture interactions and
preview fullscreen behavior, not live Junes readiness or connected media playback.

After adding the navigation and home-page links, the production build passed again.
Two targeted browser checks at 1440px and 390px verified anonymous access through
both links, the active navigation state and Preview labels, the preserved three
desktop feature columns, the new card below them, and no document overflow.
These checks used synthetic session/league responses; screenshots are under
`test-results/watch-guide-navigation/`.
