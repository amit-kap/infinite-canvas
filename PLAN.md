# Plan

## The thing

Every screen of a running app, laid out live on one canvas. You pan and zoom like a map, the
screens are the real app, you drag them into the shape of the product, and you can hand a
selection to an agent for UX comments. A dev tool for looking at a whole app at once — not a
new way to build one.

What it is not: a prototyping tool, a screenshot gallery, or a design surface. The screens
are live so that a filter, a drawer, or a hover state is one gesture away.

## Decisions

**One origin, by proxy.** Frames are iframes and `postMessage` needs a shared origin. Rather
than ask the app to add a script, `canvas` proxies the dev server: the app keeps `/`, the tool
takes `/__canvas/`. The proxy injects one `<script>` and a `<base href="/">`, strips
`X-Frame-Options`/CSP (a canvas *is* a frame host), rewrites absolute `Location` headers, and
forwards WebSocket upgrades so hot reload still works inside a frame.

**Screens are data, not code.** A screen is `{ key, state?, title, group }`. Ids are
`key` or `key~state`, so a list and the same list with a drawer open are different screens
with different comment threads. A frame's URL fully describes what it shows, which is what
makes an overlay reloadable, screenshotable and sendable. `state` is the *app's* token: an
overlay, an empty dataset, a failed request, a role — the tool only carries it, so one
mechanism covers every "same screen, different reality".

**A frame is the screen, not a picture of it.** You click it into whatever you want to see and it
does that; the state it lands in is in the URL, so it survives a reload. The canvas only carries
the token — it never needs to know that `new-case` is a drawer and `empty` is a fixture.

**The flow is what you build, not what you declare.** `Duplicate` forks a frame at the state it
is in, and a fork remembers its parent, so the path you actually walked gets drawn as you
explore. Nothing enumerates states up front and nothing declares an order: you play with the real
screen, keep the moments that matter, and arrange them. A declared flow would only be a guess
about a journey you have not taken yet.

**Nothing is drawn between screens.** The fork's lineage was the first thing to go: wires turned
a map into a prototype graph, which is exactly the Figma chaos this tool exists to avoid. A
screen's states belong to the screen (`key~state`); if a sequence matters, you put the frames in
a row. Proximity is the only relationship the canvas asserts, and `parent` is no longer stored.

**Navigation is the feature.** The canvas is a map, so it has to move like one: drag-and-pan
anywhere, trackpad deltas applied 1:1, mouse notches gliding, a flick that coasts, wheel over a
live screen chaining to the canvas once the screen has nothing left to scroll, and one map panel
holding the minimap, the zoom reading and `Fit`. Anything that makes a gesture feel like a jump
is a bug, not a preference.

**A screen is a viewport, and viewports differ.** Every frame carries its own size (`390×844`,
`1280×800`, `1920×1080`) in `layout.json`, switchable from its label, and every geometry
decision — `Fit`, the minimap, spacing, collision, alignment — reads the frame's own size.

**Config if you have one, a crawl if you don't.** `canvas.config.mjs` is exact but needs
writing. With no config the tool crawls the app in a hidden iframe — a rendered page, so
client-side routers work — and names screens from nav labels and headings. Zero-config first
run is the difference between "install it" and "set it up".

**State in the project, not the browser.** `.canvas/layout.json` and `.canvas/comments.json`
are read and written through the local API, with `localStorage` as a fallback. Commit them:
the layout and the comments then belong to the repo, not to one browser on one port.

**The agent is a mailbox.** `.canvas/review.json`: the canvas writes a request — the screens
*and the comments you wrote on them* — an agent edits the code and writes a reply, the canvas
polls, merges, acks. No SDK, no socket, no server. Any process that can write a file can be the
agent.

**You watch the fix, not a description of it.** A folder being served is watched; a change is
pushed to the browser over SSE and lands in the frames — stylesheets swapped in place so state
survives, everything else reloaded onto the route that frame was already on. A proxied dev
server needs none of this: its HMR socket is proxied and does it better.

**A package, not a folder.** `npx canvas`. One command, no copy-paste, no build step, no
dependencies.

## Phases

| # | Phase | State |
|---|---|---|
| 0 | Prototype: 16 live frames, map-grade camera, drag/snap, marquee, minimap, comments | done |
| 1 | CLI: `bin/canvas.js`, `--app`, `--port`, `--demo`, config discovery | done |
| 2 | Proxy: glue injection, framing headers, `Location`, WebSocket upgrades | done |
| 3 | Screens: config manifest + browser-side crawler, `router: 'path' \| 'query'` | done |
| 4 | File state: `/__canvas/state`, `.canvas/*.json`, localStorage fallback | done |
| 5 | Agent transport: `/__canvas/review`, `lib/agent-stub.js`, `canvas-agent` bin | done |
| 6 | Package: bins, `files`, `engines`, `check`, publish metadata | done |
| 7 | Validate on a second, unrelated app | done |
| 8 | Close the loop: comments travel to the agent, edits land live on the frames | done |
| 9 | States and flows: fork a live frame, arrange it, the path draws itself | done |
| 10 | Navigation: map-grade pan/zoom/flick, one map panel, scroll chaining into frames | done |
| 11 | Frames as viewports: size presets per frame, snapping as a switch | done |

## Verification

Checked in a real browser on 2026-10-25. Phases 1–4 on the demo; 5–7 on both apps and on an
installed copy of the tarball.

| Check | Result |
|---|---|
| `npm start` (demo, config mode) | 16 frames at 23%, 4 drawers open, brand and title from the manifest, no console errors |
| Frame URLs | `/?r=overview`, `/?r=cases&state=new-case` — no `app/` prefix |
| Glue injection | `<script src="/__canvas/glue.js">` in the served HTML; `__canvasGlue` true inside a frame |
| Duplicate channels | the demo's own `post()` plus the injected glue coexist; closing a drawer relabels `New case → Cases`, clicking a case row relabels `Cases → Case detail` |
| File state | `.canvas/layout.json` and `.canvas/comments.json` written on first boot and on a comment; `GET /__canvas/state` round-trips |
| Proxy mode | app on `:3000`, canvas on `:4175` → 16 frames, 4 drawers, stylesheet loaded, no console errors |
| Hostile app (`/tmp/hostile-app.js`) | `X-Frame-Options: DENY` + `frame-ancestors 'none'` stripped, frame renders; `Location: http://localhost:3100/new` → `/new`; WebSocket 101 through the proxy, `hello` arrives inside the iframe (`ws=open`, `msg=hello`) |
| Crawl, config-free project | `--app <dir>` from `/tmp` with no config: manifest `source: "crawl"`, router defaults to `path` |
| Crawl quality (demo) | 26 screens: 8 nav routes by nav label, detail screens by their own heading (`Impossible travel — Dana Levi`) |
| Crawl cost | ~15s for 26 screens cold; instant on reload from the `localStorage` cache |
| `--crawl` | overrides config screens and reports `screens 0` so the client crawls |
| Agent round-trip (demo) | sent `New case` → 3 comments in its thread, toast `Agent left 3 comments on 1 screen`, `review.json` ends `status: acked` |
| **Second app** (`examples/ledger`, path routing, zero canvas code) | 12 screens crawled, every frame renders its own page, labels from each page's `<h1>` (`Cash`, `Accounts receivable`), no console errors |
| Second app: live navigation | clicking a nav link inside a frame relabels that frame `Overview /` → `Invoices /invoices` |
| Second app: overlays | crawler cannot see them (no link); `Add screen → /invoices + new-invoice` puts the drawer on the canvas, renders `New invoice`, and survives a reload (saved in `layout.json`) |
| Second app: multi-select + agent | 3 screens → 6 comments across 3 threads, `review.json` `acked`, threads in `comments.json` |
| Base tag | `/accounts` served with `<base href="/">`; relative `app.css` resolves, no 404s |
| Installed package | `npm pack` → install in a temp dir → `npx canvas --demo` (16 screens, glue present) and `npx canvas --app <ledger>` (12 screens crawled in the browser) |
| `canvas-agent` standalone | `npx canvas-agent --state .canvas-agent` answers a hand-written `pending` request: `status: done`, two comments |
| **Brief reaches the agent** | a comment written on `Cases` arrives in `review.json` as `comments.cases[0].text` — the agent gets the instruction, not just the screen |
| **Fix lands live** | with the canvas open and untouched: editing `app/app.css` recoloured all 16 frames in place (no reload, `--accent` read back from inside each iframe); editing `app/data.js` updated the Cases table through a document reload |
| **Route survives the reload** | a frame navigated to `/case/2288` stayed on `/case/2288` after a script edit reloaded it |
| **Update feedback** | a MutationObserver over the frames recorded `is-updated` on all 16 for a single stylesheet change, cleared after 1.5s |
| **No reload loop** | writing `.canvas/layout.json` fires no event; `node_modules/junk/a.js` fires none; `src/deep.js` fires one |
| **States of one screen** | `cases~empty` renders "No cases yet", `~loading` 7 skeleton rows, `~error` "Couldn't load cases · 504" — the states nobody can click into, reached by URL |
| **Fork a live frame** | clicked "New case" inside the frame → it relabelled `/cases · new-case` and the state reached `layout.json`; `D` produced a second frame on that exact state |
| **A flow built by playing** | continued in the fork: submit empty → `/cases · new-case-invalid` ("Give the case a title."), fork again, fill it → `/cases · created` with 7 rows, all persisted — and nothing drawn between them |
| **Fit to selection** | selecting 2 frames → `Fit` → 25%; selecting a row of 4 → 12%, instead of the whole 20-screen map |
| **Labels at map scale** | at 9% labels ride the zoom instead of colliding; at 25%+ they stay at 1:1 |
| **Drag to pan** | drag on empty canvas moved the camera 1:1 (144, −64 for a 144, −64 drag) and the flick after release carried another 217, −96 before settling |
| **Scroll chaining** | a wheel over a live screen scrolled that screen's content; with nothing left to scroll it panned the canvas (−113px), and ⌘-wheel over the same screen zoomed 15% → 19% |
| **⇧-drag marquee** | ⇧-drag over empty canvas selected 6 screens; a plain drag panned and a plain click cleared the selection |
| **Map panel** | minimap, zoom reading, `−`/`+` and `Fit` in one control; dragging the view rectangle scrubbed the camera and kept the 1:1 grab offset |
| **Snap switch** | snap on → a 5px drag landed on the 24px lattice (120, 72); snap off → the same gesture landed at 184.9, 104.5; the setting round-tripped through `layout.json` |
| **Screen size** | chip `1280×800` → `Mobile` → frame and iframe both 390×844, chip `390×844`, size written to `layout.json`; the menu lists all three presets and closes on pick |
| **Shortcuts** | `D` duplicates (20 → 21 frames); `S` toggles snapping — both without a modifier, because Chrome eats ⌘D |
| Syntax | `npm run check` clean on all eleven files |

## Known limits

- **A fix resets JS state.** The frame reloads its document, so an open wizard step or a
  half-typed form is gone. That is what `location.reload()` means everywhere, but with 16 live
  frames it is more visible than in a single tab. Stylesheet edits are the exception: they are
  swapped in place and keep everything.
- **Watching is local and folder-only.** A proxied dev server relies on its own HMR; an app
  served from a URL with no HMR will not update in place.
- **Overlay discovery is manual.** The crawler follows links; a drawer behind a button is
  invisible. `Add screen → Any screen` and the `screens` config both cover it, but a
  one-click "capture this state" (open the drawer in a frame, then "add as screen") is the
  obvious next step and is not built.
- **Crawl cost.** ~15s cold on a 26-screen app, cached after. It runs in the browser, so it
  competes with the app it is crawling.
- **Comments are per screen, not per coordinate.** Good enough for "this screen is confusing",
  not for "this button, here". Pixel-anchored comments need a coordinate plus a way to keep it
  stable across layout changes.
- **One person.** No presence, no merge, no locking on `.canvas/`. Two canvases open on the
  same folder will overwrite each other's `layout.json`.
- **Sizes are presets, not a range.** `390×844`, `1280×800`, `1920×1080`, chosen per frame.
  A custom width, or one screen that shows two breakpoints at once, is not configurable yet.
- **Publishing.** The package name is `infinitecanvas` (both `canvas` and `infinite-canvas`
  are taken). The bin is `canvas`, so `npx canvas` works from a local install. Not published.

## Next

1. Keep JS state across a reload: re-open the drawer / re-apply the filters the frame had,
   so an agent's script edit doesn't cost you your place.
2. Size presets in the config (`size: 'mobile'` on a screen) and a custom width/height in the
   size menu, so an app whose breakpoints are neither of the three is still testable.
3. Coordinates on comments: a pin at a point inside the frame, stored as a fraction of the
   frame, drawn over the screen.
4. Publish `infinitecanvas` to npm, then test `npx canvas --app <a real Vite app>` on a machine
   that has never seen this repo.

## Built and dropped

- **Declared flows** (`flow: [{ steps: [...] }]` in the config): a path you write down before
  walking it. Replaced by `Duplicate`, which forks a live frame. The config knew the order; the
  user knew the journey — the journey won.
- **Wires between screens**: a fork drew a line to its parent, and a chain of forks drew a
  flow. It read as a prototype graph — the Figma chaos the tool exists to avoid — so the lines
  went and `parent` stopped being stored. States belong to the screen; order is arrangement.

